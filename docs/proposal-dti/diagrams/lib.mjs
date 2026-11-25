// Tiny Excalidraw scene builder matching the formal grayscale style of the DTI proposal diagrams.
// Boxes get bound Thai text; arrows are orthogonal polylines bound to box sides.
import fs from 'node:fs'

let seq = 0
const id = (p) => `${p}${++seq}`
const base = () => ({
  angle: 0,
  strokeColor: '#212529',
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 0,
  opacity: 100,
  groupIds: [],
  frameId: null,
  seed: 1 + seq * 7,
  version: 1,
  versionNonce: seq,
  isDeleted: false,
  boundElements: [],
  updated: 1,
  link: null,
  locked: false
})

export const FILL = {
  box: '#f1f3f5',
  main: '#ffffff',
  data: '#dee2e6',
  ext: '#f8f9fa',
  note: '#fff3bf'
}

export function scene(sceneOpt = {}) {
  const FS = sceneOpt.fontSize ?? 16
  const els = []
  const boxes = {}
  const api = {
    box(key, x, y, w, h, text, opt = {}) {
      const rid = id('r')
      const tid = id('t')
      const fontSize = opt.fontSize ?? FS
      const lines = String(text).split('\n')
      const r = {
        ...base(),
        id: rid,
        type: opt.shape ?? 'rectangle',
        x,
        y,
        width: w,
        height: h,
        backgroundColor: opt.fill ?? FILL.box,
        strokeStyle: opt.dashed ? 'dashed' : 'solid',
        strokeWidth: opt.strokeWidth ?? 2,
        roundness: opt.round === false ? null : null,
        boundElements: [{ type: 'text', id: tid }]
      }
      const th = lines.length * fontSize * 1.25
      const t = {
        ...base(),
        id: tid,
        type: 'text',
        x: x + 5,
        y: y + (h - th) / 2,
        width: w - 10,
        height: th,
        text,
        originalText: text,
        fontSize,
        fontFamily: 2,
        textAlign: 'center',
        verticalAlign: 'middle',
        containerId: rid,
        lineHeight: 1.25,
        autoResize: true,
        strokeColor: '#212529',
        backgroundColor: 'transparent'
      }
      if (opt.bold) t.fontFamily = 2
      if (text) els.push(r, t)
      else {
        r.boundElements = []
        els.push(r)
      }
      boxes[key] = r
      return api
    },
    // zone: dashed or tinted background frame with a caption at the top-left
    zone(x, y, w, h, caption, opt = {}) {
      els.unshift({
        ...base(),
        id: id('z'),
        type: 'rectangle',
        x,
        y,
        width: w,
        height: h,
        backgroundColor: opt.fill ?? 'transparent',
        strokeStyle: opt.dashed === false ? 'solid' : 'dashed',
        strokeWidth: 1.5,
        strokeColor: '#495057',
        roundness: null
      })
      if (caption)
        els.splice(1, 0, {
          ...base(),
          id: id('zt'),
          type: 'text',
          x: x + 10,
          y: y + 6,
          width: caption.length * 9,
          height: 24,
          text: caption,
          originalText: caption,
          fontSize: opt.fontSize ?? FS,
          fontFamily: 2,
          textAlign: 'left',
          verticalAlign: 'top',
          containerId: null,
          lineHeight: 1.25,
          autoResize: true,
          strokeColor: '#495057'
        })
      return api
    },
    text(x, y, text, opt = {}) {
      const fontSize = opt.fontSize ?? FS
      els.push({
        ...base(),
        id: id('x'),
        type: 'text',
        x,
        y,
        width: opt.width ?? text.length * fontSize * 0.55,
        height: fontSize * 1.25 * text.split('\n').length,
        text,
        originalText: text,
        fontSize,
        fontFamily: 2,
        textAlign: opt.align ?? 'left',
        verticalAlign: 'top',
        containerId: null,
        lineHeight: 1.25,
        autoResize: true,
        strokeColor: opt.color ?? '#212529'
      })
      return api
    },
    // side: 'top'|'bottom'|'left'|'right'; via: optional list of absolute intermediate points
    arrow(from, fs, to, ts, opt = {}) {
      const a = boxes[from],
        b = boxes[to]
      const pt = (r, s, f = 0.5) =>
        s === 'top'
          ? [r.x + r.width * f, r.y]
          : s === 'bottom'
            ? [r.x + r.width * f, r.y + r.height]
            : s === 'left'
              ? [r.x, r.y + r.height * f]
              : [r.x + r.width, r.y + r.height * f]
      const [sx, sy] = pt(a, fs, opt.fromAt ?? 0.5)
      const [ex, ey] = pt(b, ts, opt.toAt ?? 0.5)
      let mids = opt.via ?? []
      if (!opt.via && sx !== ex && sy !== ey) {
        const vertical = fs === 'top' || fs === 'bottom'
        mids = vertical
          ? [
              [sx, (sy + ey) / 2],
              [ex, (sy + ey) / 2]
            ]
          : [
              [(sx + ex) / 2, sy],
              [(sx + ex) / 2, ey]
            ]
      }
      const abs = [[sx, sy], ...mids, [ex, ey]]
      const points = abs.map(([px, py]) => [px - sx, py - sy])
      const aid = id('a')
      const xs = points.map((p) => p[0]),
        ys = points.map((p) => p[1])
      const arr = {
        ...base(),
        id: aid,
        type: 'arrow',
        x: sx,
        y: sy,
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys),
        points,
        strokeStyle: opt.dashed ? 'dashed' : 'solid',
        strokeWidth: 2,
        roundness: null,
        startArrowhead: opt.both ? 'arrow' : null,
        endArrowhead: 'arrow',
        startBinding: { elementId: a.id, focus: 0, gap: 1 },
        endBinding: { elementId: b.id, focus: 0, gap: 1 },
        elbowed: false,
        lastCommittedPoint: null
      }
      a.boundElements.push({ type: 'arrow', id: aid })
      b.boundElements.push({ type: 'arrow', id: aid })
      els.push(arr)
      if (opt.label) {
        // default: midpoint of the longest segment, nudged off the line
        let best = 0,
          bl = -1
        for (let i = 0; i < abs.length - 1; i++) {
          const l = Math.hypot(
            abs[i + 1][0] - abs[i][0],
            abs[i + 1][1] - abs[i][1]
          )
          if (l > bl) {
            bl = l
            best = i
          }
        }
        const horiz = abs[best][1] === abs[best + 1][1]
        const mid = [
          (abs[best][0] + abs[best + 1][0]) / 2,
          (abs[best][1] + abs[best + 1][1]) / 2
        ]
        const [lx, ly] =
          opt.labelAt ??
          (horiz
            ? [mid[0], mid[1] - 14]
            : [mid[0] + (opt.label.length * 7.7) / 2 + 10, mid[1]])
        const fsz = opt.labelSize ?? Math.round(FS * 0.85)
        const w = opt.label.length * fsz * 0.55
        els.push({
          ...base(),
          id: id('l'),
          type: 'text',
          x: lx - w / 2 + (opt.labelDx ?? 0),
          y: ly - fsz * 0.7 + (opt.labelDy ?? 0),
          width: w,
          height: fsz * 1.25,
          text: opt.label,
          originalText: opt.label,
          fontSize: fsz,
          fontFamily: 2,
          textAlign: 'center',
          verticalAlign: 'top',
          containerId: null,
          lineHeight: 1.25,
          autoResize: true,
          strokeColor: '#343a40',
          backgroundColor: 'transparent'
        })
      }
      return api
    },
    line(x1, y1, x2, y2, opt = {}) {
      els.push({
        ...base(),
        id: id('ln'),
        type: 'line',
        x: x1,
        y: y1,
        width: Math.abs(x2 - x1),
        height: Math.abs(y2 - y1),
        points: [
          [0, 0],
          [x2 - x1, y2 - y1]
        ],
        strokeStyle: opt.dashed ? 'dashed' : 'solid',
        strokeWidth: opt.width ?? 1,
        strokeColor: opt.color ?? '#adb5bd',
        roundness: null,
        startArrowhead: null,
        endArrowhead: null
      })
      return api
    },
    save(file) {
      fs.writeFileSync(
        file,
        JSON.stringify(
          {
            type: 'excalidraw',
            version: 2,
            source: 'proposal-dti/lib.mjs',
            elements: els,
            appState: { viewBackgroundColor: '#ffffff', gridSize: null },
            files: {}
          },
          null,
          1
        )
      )
      return file
    }
  }
  return api
}
