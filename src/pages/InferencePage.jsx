// InferencePage.jsx
// Runs VESTA's detection directly in the browser (no server needed) on an image, a video file
// or the webcam, with the same steps as the Python detector: COCO persons → PPE model on each
// person crop → head/torso rule. Results on this page are NOT saved to Firestore.
import { useCallback, useEffect, useRef, useState } from 'react'
import { CLASSES, CLASS_COLORS, checkCompliance, detect, detectPersonFirst, loadModels } from '../utils/yolo'
import { CameraIcon, DownloadIcon } from '../components/Icons'

const SOURCES = [
  { id: 'image', label: 'Image' },
  { id: 'video', label: 'Video file' },
  { id: 'webcam', label: 'Webcam' },
]

const SAMPLES = ['sample-1.jpg', 'sample-2.jpg', 'sample-3.jpg'].map(
  (f) => `${import.meta.env.BASE_URL}samples/${f}`,
)

// ---------- Drawing ----------
function drawFrame(canvas, source, w, h, boxes, compliance, rule) {
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.drawImage(source, 0, 0, w, h)

  const line = Math.max(2, Math.round(Math.min(w, h) / 250))
  const font = Math.max(12, Math.round(Math.min(w, h) / 40))
  ctx.font = `600 ${font}px Inter, system-ui, sans-serif`
  ctx.textBaseline = 'top'

  // Under the person rule, colour each person box by its result
  const personColor = new Map()
  if (rule === 'person') {
    for (const wk of compliance.workers) personColor.set(wk.box, wk.compliant ? '#2f9e5b' : '#d93f3f')
  }

  const personText = new Map()
  if (rule === 'person') {
    for (const wk of compliance.workers) {
      personText.set(wk.box, wk.compliant ? 'COMPLIANT' : `NON-COMPLIANT: ${wk.missing.join(', ')}`)
    }
  }

  for (const b of boxes) {
    const color = personColor.get(b) ?? CLASS_COLORS[b.label]
    ctx.strokeStyle = color
    ctx.lineWidth = b.label === 'person' ? line + 1 : line
    if (b.label === 'person' && rule !== 'person') ctx.setLineDash([line * 4, line * 2])
    ctx.strokeRect(b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1)
    ctx.setLineDash([])

    const text = personText.get(b) ?? `${b.label} ${(b.confidence * 100).toFixed(0)}%`
    const tw = ctx.measureText(text).width + 8
    const th = font + 6
    const ty = b.y1 - th < 0 ? b.y1 : b.y1 - th
    ctx.fillStyle = color
    ctx.fillRect(b.x1, ty, tw, th)
    ctx.fillStyle = '#fff'
    ctx.fillText(text, b.x1 + 4, ty + 3)
  }
}

// ---------- Small pieces ----------
function Slider({ label, value, onChange, min, max, step, help }) {
  return (
    <label className="block py-2">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">{label}</span>
        <span className="font-mono text-sm">{value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-[#f2551d]"
      />
      <p className="text-xs text-muted">{help}</p>
    </label>
  )
}

function Stat({ label, value }) {
  return (
    <div>
      <p className="label">{label}</p>
      <p className="mt-0.5 font-mono text-sm">{value}</p>
    </div>
  )
}

// ---------- Page ----------
export default function InferencePage() {
  const [model, setModel] = useState({ status: 'loading' }) // loading | ready | error
  const [source, setSource] = useState('image')
  const [confidence, setConfidence] = useState(0.3)
  const [iouThreshold, setIouThreshold] = useState(0.7)
  const [rule, setRule] = useState('person') // person | any
  const [result, setResult] = useState(null) // { boxes, timing, compliance }
  const [fps, setFps] = useState(null)
  const [hasMedia, setHasMedia] = useState(false)
  const [message, setMessage] = useState(null)
  const [dragging, setDragging] = useState(false)

  const canvasRef = useRef(null)
  const videoRef = useRef(null)
  const imageRef = useRef(null) // the last loaded Image, so it can be re-run when sliders change
  const streamRef = useRef(null)
  const loopRef = useRef(0) // increases each time a video loop starts; an old loop stops itself
  const settingsRef = useRef({ confidence, iouThreshold, rule })
  settingsRef.current = { confidence, iouThreshold, rule }

  // 1. Load the model once
  useEffect(() => {
    let cancelled = false
    loadModels()
      .then((m) => !cancelled && setModel({ status: 'ready', ...m }))
      .catch((err) => !cancelled && setModel({ status: 'error', error: err.message }))
    return () => {
      cancelled = true
    }
  }, [])

  // Run the model on one frame and draw it
  const runOnce = useCallback(
    async (el, w, h) => {
      const { confidence: conf, iouThreshold: iouT, rule: r } = settingsRef.current
      const opts = { confidence: conf, iouThreshold: iouT }
      let boxes
      let timing
      let compliance
      if (r === 'person') {
        // Same steps as vesta_detect.py: COCO persons, then the PPE model on each person crop
        const out = await detectPersonFirst(model, el, w, h, opts)
        compliance = checkCompliance(out.boxes, out.persons)
        boxes = [...out.persons, ...out.boxes]
        timing = out.timing
      } else {
        const out = await detect(model.session, el, w, h, opts)
        compliance = checkCompliance(out.boxes)
        boxes = out.boxes
        timing = out.timing
      }
      if (canvasRef.current) drawFrame(canvasRef.current, el, w, h, boxes, compliance, r)
      setResult({ boxes, timing, compliance })
      return timing
    },
    [model],
  )

  // Stop the video loop and the webcam
  const stopMedia = useCallback(() => {
    loopRef.current++
    const v = videoRef.current
    if (v) {
      v.pause()
      if (v.src) URL.revokeObjectURL(v.src)
      v.removeAttribute('src')
      v.srcObject = null
    }
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setFps(null)
  }, [])

  useEffect(() => stopMedia, [stopMedia]) // also stop when leaving the page

  // Keep running the model on a playing video, one frame at a time
  const startLoop = useCallback(() => {
    const id = ++loopRef.current
    const v = videoRef.current
    let last = performance.now()
    let smooth = null
    const tick = async () => {
      if (id !== loopRef.current) return
      if (v.readyState >= 2 && !v.paused && !v.ended && v.videoWidth) {
        await runOnce(v, v.videoWidth, v.videoHeight)
        const now = performance.now()
        const instant = 1000 / (now - last)
        last = now
        smooth = smooth === null ? instant : smooth * 0.85 + instant * 0.15
        setFps(smooth)
      } else {
        last = performance.now()
      }
      requestAnimationFrame(tick)
    }
    tick()
  }, [runOnce])

  // 2. Image
  const openImage = useCallback(
    (url) => {
      stopMedia()
      const img = new Image()
      img.onload = () => {
        imageRef.current = img
        setHasMedia(true)
        setMessage(null)
        runOnce(img, img.naturalWidth, img.naturalHeight)
      }
      img.onerror = () => setMessage('Could not open that image.')
      img.src = url
    },
    [runOnce, stopMedia],
  )

  // 3. Video file
  const openVideo = useCallback(
    (file) => {
      stopMedia()
      imageRef.current = null
      const v = videoRef.current
      v.src = URL.createObjectURL(file)
      v.loop = true
      v.muted = true
      v.play().then(
        () => {
          setHasMedia(true)
          setMessage(null)
          startLoop()
        },
        () => setMessage('Could not play that video. Try an .mp4 file.'),
      )
    },
    [startLoop, stopMedia],
  )

  // 4. Webcam
  const openWebcam = useCallback(async () => {
    stopMedia()
    imageRef.current = null
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } })
      streamRef.current = stream
      const v = videoRef.current
      v.srcObject = stream
      v.muted = true
      await v.play()
      setHasMedia(true)
      setMessage(null)
      startLoop()
    } catch (err) {
      setMessage(`Could not open the webcam: ${err.message}`)
    }
  }, [startLoop, stopMedia])

  // Re-run a still image when a slider or the rule changes
  useEffect(() => {
    const img = imageRef.current
    if (img && model.status === 'ready') runOnce(img, img.naturalWidth, img.naturalHeight)
  }, [confidence, iouThreshold, rule, runOnce, model.status])

  function switchSource(id) {
    stopMedia()
    imageRef.current = null
    setHasMedia(false)
    setResult(null)
    setMessage(null)
    setSource(id)
  }

  function handleFile(file) {
    if (!file) return
    if (source === 'image' && file.type.startsWith('image/')) openImage(URL.createObjectURL(file))
    else if (source === 'video' && file.type.startsWith('video/')) openVideo(file)
    else setMessage(`Please choose ${source === 'image' ? 'an image' : 'a video'} file.`)
  }

  function downloadFrame() {
    canvasRef.current?.toBlob((blob) => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `vesta-detection-${Date.now()}.png`
      a.click()
      URL.revokeObjectURL(a.href)
    })
  }

  // ---------- Results summary ----------
  const counts = Object.fromEntries(CLASSES.map((c) => [c, 0]))
  result?.boxes.forEach((b) => counts[b.label]++)
  const workers = result?.compliance.workers ?? []
  const stray = result?.compliance.strayViolations ?? []
  const violationBoxes = counts['no helmet'] + counts['no vest']
  const nonCompliant =
    rule === 'person' ? workers.filter((w) => !w.compliant).length : violationBoxes
  const ready = model.status === 'ready'

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Run detection</h1>
        <p className="mt-1 text-sm text-muted">
          Try the trained YOLOv11n model on an image, a video or your webcam. It runs on this
          computer in the browser; nothing is uploaded or saved.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ---------- Left: source + picture ---------- */}
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            {SOURCES.map((s) => (
              <button
                key={s.id}
                onClick={() => switchSource(s.id)}
                className={`rounded-full px-3 py-1.5 text-sm ${
                  source === s.id ? 'bg-ink text-white' : 'text-muted hover:bg-page hover:text-ink'
                }`}
              >
                {s.label}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-2">
              {fps !== null && (
                <span className="rounded-full bg-good-soft px-2.5 py-1 font-mono text-xs text-good">
                  {fps.toFixed(1)} FPS
                </span>
              )}
              {hasMedia && (
                <button
                  onClick={downloadFrame}
                  className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs hover:bg-page"
                >
                  <DownloadIcon size={14} /> Save frame
                </button>
              )}
            </div>
          </div>

          <div
            className={`relative flex min-h-[420px] items-center justify-center bg-[#0f1115] ${
              dragging ? 'ring-4 ring-inset ring-accent' : ''
            }`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              handleFile(e.dataTransfer.files[0])
            }}
          >
            <canvas
              ref={canvasRef}
              className={`max-h-[70vh] w-full object-contain ${hasMedia ? '' : 'hidden'}`}
            />
            <video ref={videoRef} playsInline className="hidden" />

            {!hasMedia && (
              <div className="max-w-sm p-6 text-center text-stone-300">
                {!ready ? (
                  <p className="text-sm">
                    {model.status === 'loading'
                      ? 'Loading the models (21 MB)…'
                      : `The model could not be loaded: ${model.error}`}
                  </p>
                ) : source === 'webcam' ? (
                  <>
                    <CameraIcon size={36} />
                    <p className="mt-3 text-sm">The browser will ask for permission to use the camera.</p>
                    <button
                      onClick={openWebcam}
                      className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:brightness-110"
                    >
                      Start webcam
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-sm">
                      Drag {source === 'image' ? 'an image' : 'a video'} here, or
                    </p>
                    <label className="mt-3 inline-block cursor-pointer rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:brightness-110">
                      Choose a file
                      <input
                        type="file"
                        accept={source === 'image' ? 'image/*' : 'video/*'}
                        className="hidden"
                        onChange={(e) => handleFile(e.target.files[0])}
                      />
                    </label>
                    {source === 'image' && (
                      <div className="mt-5">
                        <p className="label text-stone-400">Or try a test image</p>
                        <div className="mt-2 flex justify-center gap-2">
                          {SAMPLES.map((src, i) => (
                            <button
                              key={src}
                              onClick={() => openImage(src)}
                              className="overflow-hidden rounded-md ring-1 ring-white/20 hover:ring-accent"
                              aria-label={`Test image ${i + 1}`}
                            >
                              <img src={src} alt="" className="h-16 w-16 object-cover" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-muted">
            {CLASSES.map((c) => (
              <span key={c} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: CLASS_COLORS[c] }} />
                {c}
              </span>
            ))}
            {message && <span className="ml-auto text-bad">{message}</span>}
            {hasMedia && source !== 'webcam' && !message && (
              <button onClick={() => switchSource(source)} className="ml-auto underline hover:text-ink">
                Clear
              </button>
            )}
          </div>
        </section>

        {/* ---------- Right: settings + results ---------- */}
        <aside className="space-y-5">
          <section className="card p-4">
            <p className="label">Result</p>
            {!result ? (
              <p className="mt-2 text-sm text-muted">No frame analysed yet.</p>
            ) : (
              <>
                <div
                  className={`mt-2 rounded-lg px-3 py-2.5 text-sm font-semibold ${
                    nonCompliant > 0 ? 'bg-bad-soft text-bad' : 'bg-good-soft text-good'
                  }`}
                >
                  {nonCompliant > 0
                    ? rule === 'person'
                      ? `${nonCompliant} non-compliant worker${nonCompliant > 1 ? 's' : ''}`
                      : `${nonCompliant} violation${nonCompliant > 1 ? 's' : ''} detected`
                    : rule === 'person' && workers.length === 0
                      ? 'No person detected'
                      : 'No violation'}
                </div>

                <div className="mt-3 grid grid-cols-5 gap-1 text-center">
                  {CLASSES.map((c) => (
                    <div key={c} className="rounded-md bg-page px-1 py-2">
                      <p className="font-mono text-lg font-semibold" style={{ color: CLASS_COLORS[c] }}>
                        {counts[c]}
                      </p>
                      <p className="text-[10px] leading-tight text-muted">{c}</p>
                    </div>
                  ))}
                </div>

                {rule === 'person' && workers.length > 0 && (
                  <ul className="mt-3 max-h-48 space-y-1.5 overflow-auto">
                    {workers.map((w) => (
                      <li key={w.id} className="flex items-start gap-2 text-sm">
                        <span
                          className={`mt-1 h-2 w-2 shrink-0 rounded-full ${w.compliant ? 'bg-good' : 'bg-bad'}`}
                        />
                        <span>
                          <span className="font-medium">Person {w.id}</span>{' '}
                          <span className="text-muted">
                            {w.compliant ? 'hard hat and vest' : w.reasons.join(', ').toLowerCase()}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {rule === 'person' && stray.length > 0 && (
                  <p className="mt-3 rounded-lg bg-accent-soft px-3 py-2 text-xs text-[#9a3412]">
                    {stray.length} violation box{stray.length > 1 ? 'es' : ''} not inside any detected
                    person {stray.length > 1 ? 'were' : 'was'} ignored by the person-first rule.
                  </p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
                  <Stat label="Total per frame" value={`${result.timing.total.toFixed(0)} ms`} />
                  <Stat label="Model passes" value={result.timing.passes} />
                  <Stat label="Persons" value={counts.person} />
                  <Stat label="Boxes" value={result.boxes.length} />
                </div>
              </>
            )}
          </section>

          <section className="card p-4">
            <p className="label">Settings</p>
            <Slider
              label="Confidence threshold"
              value={confidence}
              onChange={setConfidence}
              min={0.05}
              max={0.95}
              step={0.05}
              help="PPE boxes below this confidence are hidden (0.30 = same as the detector). Persons use 0.40."
            />
            <Slider
              label="NMS IoU threshold"
              value={iouThreshold}
              onChange={setIouThreshold}
              min={0.1}
              max={0.95}
              step={0.05}
              help="Overlapping boxes of the same class above this IoU are merged."
            />
            <div className="pt-2">
              <p className="text-sm font-medium">Compliance rule</p>
              {[
                [
                  'person',
                  'Person-first, as in the detector',
                  'Finds each person, zooms in, and checks for a hard hat on the head and a vest on the torso.',
                ],
                [
                  'any',
                  'Full frame (PPE model only)',
                  'Whole frame at 640 px; any “no helmet” or “no vest” box counts. Misses small workers.',
                ],
              ].map(([id, title, help]) => (
                <label key={id} className="mt-2 flex cursor-pointer gap-2">
                  <input
                    type="radio"
                    name="rule"
                    checked={rule === id}
                    onChange={() => setRule(id)}
                    className="mt-1 accent-[#f2551d]"
                  />
                  <span>
                    <span className="block text-sm">{title}</span>
                    <span className="block text-xs text-muted">{help}</span>
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="card p-4">
            <p className="label">Model</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <Stat label="PPE model" value="YOLOv11n (class-weighted)" />
              <Stat label="Person model" value="YOLOv11n (COCO)" />
              <Stat
                label="Runs on"
                value={ready ? model.backend : model.status === 'loading' ? 'loading…' : 'error'}
              />
              <Stat label="Load time" value={ready ? `${(model.loadMs / 1000).toFixed(1)} s` : '–'} />
            </div>
            <p className="mt-3 text-xs text-muted">
              Browser speed is not the same as the Python/OpenVINO speed reported in Chapter 4. Test
              images: Worker Hardhat Vest dataset (cv, 2025), CC BY 4.0.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
