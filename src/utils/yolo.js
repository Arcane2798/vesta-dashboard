// yolo.js
// Runs VESTA's detection in the browser with ONNX Runtime Web, using the same steps as the
// Python detector (Backend/vesta_detect.py):
//   1. find each person with a COCO-pretrained YOLOv11n (class 0 = person)
//   2. zoom into each person (padded crop) and run the trained PPE model on that crop,
//      so small or distant workers become large enough for the hard hat and vest to be seen
//   3. person-first rule: a hard hat must sit in the head zone and a vest in the torso zone
// The models were exported from the .pt files with:
//   YOLO('best.pt').export(format='onnx', imgsz=640, opset=17)      -> vesta-yolo11n.onnx (1 x 9 x 8400)
//   YOLO('yolo11n.pt').export(format='onnx', imgsz=640, opset=17)   -> coco-yolo11n.onnx  (1 x 84 x 8400)
import * as ort from 'onnxruntime-web'

const BASE = import.meta.env.BASE_URL
export const PPE_MODEL_URL = `${BASE}models/vesta-yolo11n.onnx`
export const PERSON_MODEL_URL = `${BASE}models/coco-yolo11n.onnx`
export const INPUT_SIZE = 640

// Same order as data.yaml in the dataset
export const CLASSES = ['helmet', 'no helmet', 'no vest', 'person', 'vest']

// Settings copied from vesta_detect.py
export const PERSON_CONF = 0.4 // COCO person confidence
const CROP_PAD_X = 0.3 // crop widened by 30% of the person width on each side
const CROP_PAD_TOP = 0.1
const CROP_PAD_BOTTOM = 0.05
const LINK_SHARE = 0.5 // a PPE box belongs to a person when >= 50% of it lies inside the person box
const CROSS_CROP_IOU = 0.5 // same-class boxes from different crops overlapping this much are one object

// Box colours per class (violations use the dashboard's orange and navy)
export const CLASS_COLORS = {
  helmet: '#2f9e5b',
  'no helmet': '#f2551d',
  'no vest': '#1f2a5c',
  person: '#8a8580',
  vest: '#1d9bb5',
}

// ---------- 1. Load the models ----------
// Tries the GPU (WebGPU) first and falls back to the CPU (WebAssembly).
async function createSession(url) {
  const attempts = 'gpu' in navigator ? [['webgpu'], ['wasm']] : [['wasm']]
  let lastError
  for (const executionProviders of attempts) {
    try {
      const session = await ort.InferenceSession.create(url, {
        executionProviders,
        graphOptimizationLevel: 'all',
      })
      return { session, backend: executionProviders[0] === 'webgpu' ? 'WebGPU (GPU)' : 'WebAssembly (CPU)' }
    } catch (err) {
      lastError = err
    }
  }
  throw lastError
}

export async function loadModels() {
  const started = performance.now()
  const [ppe, person] = await Promise.all([createSession(PPE_MODEL_URL), createSession(PERSON_MODEL_URL)])
  return {
    session: ppe.session,
    personSession: person.session,
    backend: ppe.backend,
    loadMs: performance.now() - started,
  }
}

// ---------- 2. Pre-processing ----------
// "Letterbox": shrink a region of the frame to fit 640 x 640 without stretching, and fill the rest
// with grey (114), the same way Ultralytics does it. Remember scale and padding to map boxes back.
const work = document.createElement('canvas')
work.width = INPUT_SIZE
work.height = INPUT_SIZE
const workCtx = work.getContext('2d', { willReadFrequently: true })

function preprocess(source, region) {
  const { sx, sy, sw, sh } = region
  const scale = Math.min(INPUT_SIZE / sw, INPUT_SIZE / sh)
  const w = Math.round(sw * scale)
  const h = Math.round(sh * scale)
  const padX = (INPUT_SIZE - w) / 2
  const padY = (INPUT_SIZE - h) / 2

  workCtx.fillStyle = 'rgb(114,114,114)'
  workCtx.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE)
  workCtx.drawImage(source, sx, sy, sw, sh, padX, padY, w, h)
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

// Turns the raw output into boxes in frame coordinates.
// keepClass: only keep candidates whose best class is this index (null = keep all).
function postprocess(output, prep, region, names, confThreshold, iouThreshold, keepClass = null) {
  const { scale, padX, padY } = prep
  const { sx, sy, sw, sh } = region
  const data = output.data
  const n = output.dims[2] // 8400
  const numClasses = output.dims[1] - 4
  const boxes = []
  for (let i = 0; i < n; i++) {
    let best = 0
    let cls = -1
    for (let c = 0; c < numClasses; c++) {
      const score = data[(4 + c) * n + i]
      if (score > best) {
        best = score
        cls = c
      }
    }
    if (best < confThreshold || (keepClass !== null && cls !== keepClass)) continue

    const cx = data[i]
    const cy = data[n + i]
    const w = data[2 * n + i]
    const h = data[3 * n + i]
    const clamp = (v, max) => Math.min(Math.max(v, 0), max)
    boxes.push({
      cls,
      label: names ? names[cls] : 'person',
      confidence: best,
      x1: sx + clamp((cx - w / 2 - padX) / scale, sw),
      y1: sy + clamp((cy - h / 2 - padY) / scale, sh),
      x2: sx + clamp((cx + w / 2 - padX) / scale, sw),
      y2: sy + clamp((cy + h / 2 - padY) / scale, sh),
    })
  }
  return nms(boxes, iouThreshold).slice(0, 300)
}

async function runModel(session, source, region, names, conf, iouT, keepClass = null) {
  const prep = preprocess(source, region)
  const result = await session.run({ [session.inputNames[0]]: prep.tensor })
  return postprocess(result[session.outputNames[0]], prep, region, names, conf, iouT, keepClass)
}

// ---------- 4a. Full frame (old method) ----------
// The whole frame is shrunk to 640 x 640 and the PPE model runs once.
export async function detect(session, source, srcW, srcH, { confidence = 0.25, iouThreshold = 0.7 } = {}) {
  const t0 = performance.now()
  const boxes = await runModel(session, source, { sx: 0, sy: 0, sw: srcW, sh: srcH }, CLASSES, confidence, iouThreshold)
  const ms = performance.now() - t0
  return { boxes, persons: null, timing: { infer: ms, total: ms, passes: 1 } }
}

// ---------- 4b. Person first, as in vesta_detect.py ----------
// Step 1: COCO model finds the persons. Step 2: the PPE model runs on a padded crop of each person.
export async function detectPersonFirst(models, source, srcW, srcH, { confidence = 0.3, iouThreshold = 0.7 } = {}) {
  const t0 = performance.now()
  const persons = await runModel(
    models.personSession, source, { sx: 0, sy: 0, sw: srcW, sh: srcH }, null, PERSON_CONF, iouThreshold, 0,
  )
  const ppe = []
  for (const p of persons) {
    const pw = p.x2 - p.x1
    const ph = p.y2 - p.y1
    const X1 = Math.max(0, Math.floor(p.x1 - CROP_PAD_X * pw))
    const Y1 = Math.max(0, Math.floor(p.y1 - CROP_PAD_TOP * ph))
    const X2 = Math.min(srcW, Math.floor(p.x2 + CROP_PAD_X * pw))
    const Y2 = Math.min(srcH, Math.floor(p.y2 + CROP_PAD_BOTTOM * ph))
    if (X2 - X1 < 8 || Y2 - Y1 < 8) continue
    const found = await runModel(
      models.session, source, { sx: X1, sy: Y1, sw: X2 - X1, sh: Y2 - Y1 }, CLASSES, confidence, iouThreshold,
    )
    for (const b of found) if (b.label !== 'person') ppe.push(b)
  }
  // Neighbouring crops overlap, so one hard hat can be found twice: merge same-class duplicates
  const merged = nms(ppe, CROSS_CROP_IOU)
  const ms = performance.now() - t0
  return { boxes: merged, persons, timing: { infer: ms, total: ms, passes: 1 + persons.length } }
}

// ---------- 5. Person-first compliance rule (thesis Section 3.9.2, same as vesta_detect.py) ----------
// A PPE or violation box belongs to the person that contains the largest share of it (at least 50%).
// (IoU is not used: a small helmet vs a large person box always gives a tiny IoU.)
// Head zone = top 30% of the person box, torso zone = 30–75%.
//   hard hat worn = a "helmet" box in the head zone;  vest worn = a "vest" box in the head/torso zone
//   NO HELMET = a "no helmet" box in the head zone, OR no hard hat in the head zone
//   NO VEST   = a "no vest" box on the person,     OR no vest in the torso zone
// A person lying down (box wider than tall) counts a vest anywhere on the body.
function shareInside(ppe, person) {
  const x1 = Math.max(ppe.x1, person.x1)
  const y1 = Math.max(ppe.y1, person.y1)
  const x2 = Math.min(ppe.x2, person.x2)
  const y2 = Math.min(ppe.y2, person.y2)
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  const area = (ppe.x2 - ppe.x1) * (ppe.y2 - ppe.y1)
  return area > 0 ? inter / area : 0
}

function zoneOf(box, person) {
  const rel = ((box.y1 + box.y2) / 2 - person.y1) / Math.max(1e-6, person.y2 - person.y1)
  if (rel <= 0.3) return 'head'
  if (rel <= 0.75) return 'torso'
  return 'other'
}

// persons: boxes from the person model, or null to use the PPE model's own "person" class
export function checkCompliance(boxes, persons = null) {
  const people = persons ?? boxes.filter((b) => b.label === 'person')
  const others = boxes.filter((b) => b.label !== 'person')
  const items = people.map(() => [])
  const used = new Set()

  for (const box of others) {
    let bestIndex = -1
    let bestShare = LINK_SHARE
    people.forEach((p, i) => {
      const s = shareInside(box, p)
      if (s >= bestShare) {
        bestIndex = i
        bestShare = s
      }
    })
    if (bestIndex >= 0) {
      items[bestIndex].push({ label: box.label, zone: zoneOf(box, people[bestIndex]) })
      used.add(box)
    }
  }

  const workers = people.map((person, index) => {
    const its = items[index]
    const lying = person.x2 - person.x1 > person.y2 - person.y1
    const helmetOn = its.some((b) => b.label === 'helmet' && b.zone === 'head')
    const vestOn = its.some((b) => b.label === 'vest' && (lying || b.zone === 'torso' || b.zone === 'head'))
    const noHelmet = its.some((b) => b.label === 'no helmet' && b.zone === 'head')
    const noVest = its.some((b) => b.label === 'no vest')
    const reasons = []
    if (noHelmet) reasons.push('No hard hat detected on head')
    else if (!helmetOn) reasons.push('Hard hat not found on head')
    if (noVest) reasons.push('No vest detected on body')
    else if (!vestOn) reasons.push('Vest not found on torso')
    const missing = []
    if (noHelmet || !helmetOn) missing.push('NO HELMET')
    if (noVest || !vestOn) missing.push('NO VEST')
    return { id: index + 1, box: person, compliant: reasons.length === 0, reasons, missing }
  })

  // Violation boxes that do not sit inside any detected person
  const strayViolations = others.filter((b) => !used.has(b) && (b.label === 'no helmet' || b.label === 'no vest'))
  return { workers, strayViolations }
}
