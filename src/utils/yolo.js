// yolo.js
// Runs the trained YOLOv11n model in the browser with ONNX Runtime Web.
// The model file (public/models/vesta-yolo11n.onnx) was exported from best.pt with:
//   YOLO('best.pt').export(format='onnx', imgsz=640, opset=17, simplify=True)
// Input:  1 x 3 x 640 x 640 image, RGB, values 0–1
// Output: 1 x 9 x 8400  →  for each of 8,400 candidate boxes: cx, cy, w, h + 5 class scores
import * as ort from 'onnxruntime-web'

export const MODEL_URL = `${import.meta.env.BASE_URL}models/vesta-yolo11n.onnx`
export const INPUT_SIZE = 640

// Same order as data.yaml in the dataset
export const CLASSES = ['helmet', 'no helmet', 'no vest', 'person', 'vest']

// Box colours per class (violations use the dashboard's orange and navy)
export const CLASS_COLORS = {
  helmet: '#2f9e5b',
  'no helmet': '#f2551d',
  'no vest': '#1f2a5c',
  person: '#8a8580',
  vest: '#1d9bb5',
}

// ---------- 1. Load the model ----------
// Tries the GPU (WebGPU) first and falls back to the CPU (WebAssembly).
export async function loadModel() {
  const started = performance.now()
  const attempts = 'gpu' in navigator ? [['webgpu'], ['wasm']] : [['wasm']]
  let lastError
  for (const executionProviders of attempts) {
    try {
      const session = await ort.InferenceSession.create(MODEL_URL, {
        executionProviders,
        graphOptimizationLevel: 'all',
      })
      return {
        session,
        backend: executionProviders[0] === 'webgpu' ? 'WebGPU (GPU)' : 'WebAssembly (CPU)',
        loadMs: performance.now() - started,
      }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError
}

// ---------- 2. Pre-processing ----------
// "Letterbox": shrink the frame to fit 640 x 640 without stretching, and fill the rest with grey (114),
// the same way Ultralytics does it. Remember the scale and padding to map boxes back later.
const work = document.createElement('canvas')
work.width = INPUT_SIZE
work.height = INPUT_SIZE
const workCtx = work.getContext('2d', { willReadFrequently: true })

function preprocess(source, srcW, srcH) {
  const scale = Math.min(INPUT_SIZE / srcW, INPUT_SIZE / srcH)
  const w = Math.round(srcW * scale)
  const h = Math.round(srcH * scale)
  const padX = (INPUT_SIZE - w) / 2
  const padY = (INPUT_SIZE - h) / 2

  workCtx.fillStyle = 'rgb(114,114,114)'
  workCtx.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE)
  workCtx.drawImage(source, padX, padY, w, h)
  const { data } = workCtx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE)

  // RGBA pixels (row by row) → three separate colour planes (R, G, B), values 0–1
  const area = INPUT_SIZE * INPUT_SIZE
  const input = new Float32Array(3 * area)
  for (let i = 0; i < area; i++) {
    input[i] = data[i * 4] / 255
    input[i + area] = data[i * 4 + 1] / 255
    input[i + 2 * area] = data[i * 4 + 2] / 255
  }
  return { tensor: new ort.Tensor('float32', input, [1, 3, INPUT_SIZE, INPUT_SIZE]), scale, padX, padY }
}

// ---------- 3. Post-processing ----------
export function iou(a, b) {
  const x1 = Math.max(a.x1, b.x1)
  const y1 = Math.max(a.y1, b.y1)
  const x2 = Math.min(a.x2, b.x2)
  const y2 = Math.min(a.y2, b.y2)
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  const union = (a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter
  return union > 0 ? inter / union : 0
}

// Non-maximum suppression, per class: keep the best box and drop others of the same class that overlap it.
function nms(boxes, iouThreshold) {
  boxes.sort((a, b) => b.confidence - a.confidence)
  const kept = []
  for (const box of boxes) {
    if (kept.every((k) => k.cls !== box.cls || iou(k, box) < iouThreshold)) kept.push(box)
  }
  return kept
}

function postprocess(output, { scale, padX, padY }, srcW, srcH, confThreshold, iouThreshold) {
  const data = output.data
  const n = output.dims[2] // 8400
  const numClasses = output.dims[1] - 4
  const boxes = []
  for (let i = 0; i < n; i++) {
    // Best class for this candidate box
    let best = 0
    let cls = -1
    for (let c = 0; c < numClasses; c++) {
      const score = data[(4 + c) * n + i]
      if (score > best) {
        best = score
        cls = c
      }
    }
    if (best < confThreshold) continue

    // Centre/size in the 640 x 640 image → corners in the original frame
    const cx = data[i]
    const cy = data[n + i]
    const w = data[2 * n + i]
    const h = data[3 * n + i]
    const clamp = (v, max) => Math.min(Math.max(v, 0), max)
    boxes.push({
      cls,
      label: CLASSES[cls],
      confidence: best,
      x1: clamp((cx - w / 2 - padX) / scale, srcW),
      y1: clamp((cy - h / 2 - padY) / scale, srcH),
      x2: clamp((cx + w / 2 - padX) / scale, srcW),
      y2: clamp((cy + h / 2 - padY) / scale, srcH),
    })
  }
  return nms(boxes, iouThreshold).slice(0, 300)
}

// ---------- 4. Everything together ----------
// source = an <img>, <video> or <canvas>. Returns the boxes plus how long each step took.
export async function detect(session, source, srcW, srcH, { confidence = 0.25, iouThreshold = 0.7 } = {}) {
  const t0 = performance.now()
  const prep = preprocess(source, srcW, srcH)
  const t1 = performance.now()
  const result = await session.run({ [session.inputNames[0]]: prep.tensor })
  const t2 = performance.now()
  const output = result[session.outputNames[0]]
  const boxes = postprocess(output, prep, srcW, srcH, confidence, iouThreshold)
  const t3 = performance.now()
  return {
    boxes,
    timing: { pre: t1 - t0, infer: t2 - t1, post: t3 - t2, total: t3 - t0 },
  }
}

// ---------- 5. Person-first compliance rule (thesis Section 3.9.2) ----------
// A PPE or violation box belongs to a person when at least `overlap` of the PPE box lies inside
// the person box. (IoU is not used: a small helmet vs a large person box always gives a tiny IoU.)
// A person is NON-COMPLIANT if a "no helmet"/"no vest" box belongs to them, or if a helmet or vest is missing.
// COMPLIANT only if both a helmet and a vest belong to them and no violation box does.
function shareInside(ppe, person) {
  const x1 = Math.max(ppe.x1, person.x1)
  const y1 = Math.max(ppe.y1, person.y1)
  const x2 = Math.min(ppe.x2, person.x2)
  const y2 = Math.min(ppe.y2, person.y2)
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  const area = (ppe.x2 - ppe.x1) * (ppe.y2 - ppe.y1)
  return area > 0 ? inter / area : 0
}

export function checkCompliance(boxes, overlap = 0.5) {
  const persons = boxes.filter((b) => b.label === 'person')
  const others = boxes.filter((b) => b.label !== 'person')
  const used = new Set()

  const workers = persons.map((person, index) => {
    const has = { helmet: false, vest: false, 'no helmet': false, 'no vest': false }
    for (const box of others) {
      if (shareInside(box, person) >= overlap) {
        has[box.label] = true
        used.add(box)
      }
    }
    const reasons = []
    if (has['no helmet']) reasons.push('No hard hat detected on head')
    else if (!has.helmet) reasons.push('Hard hat not found')
    if (has['no vest']) reasons.push('No vest detected on body')
    else if (!has.vest) reasons.push('Vest not found')
    return { id: index + 1, box: person, compliant: reasons.length === 0, reasons, has }
  })

  // Violation boxes that do not sit inside any detected person (ignored by the rule)
  const strayViolations = others.filter(
    (b) => !used.has(b) && (b.label === 'no helmet' || b.label === 'no vest'),
  )
  return { workers, strayViolations }
}
