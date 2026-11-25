import { describe, expect, it } from 'vitest'
import { decodeUploadFilename } from '../src/common/upload-filename.js'

describe('decodeUploadFilename', () => {
  it('re-decodes a Thai UTF-8 name that multer read as latin1', () => {
    const mojibake = Buffer.from('รูปภาพส่วนตัว.png', 'utf8').toString('latin1')
    expect(decodeUploadFilename(mojibake)).toBe('รูปภาพส่วนตัว.png')
  })

  it('keeps names that are already correct', () => {
    expect(decodeUploadFilename('รูปภาพ.png')).toBe('รูปภาพ.png')
    expect(decodeUploadFilename('emblem.png')).toBe('emblem.png')
  })

  it('keeps a genuine latin1 name that is not valid UTF-8', () => {
    expect(decodeUploadFilename('café.png')).toBe('café.png')
  })
})
