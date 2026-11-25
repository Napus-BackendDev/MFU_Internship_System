/**
 * Multer reads multipart file names as latin1, so a UTF-8 name such as
 * "รูปภาพ.png" arrives as mojibake. Re-decode it when that yields clean text.
 */
export function decodeUploadFilename(name: string): string {
  if (/[฀-๿]/u.test(name)) return name
  try {
    const fixed = Buffer.from(name, 'latin1').toString('utf8')
    if (fixed && !fixed.includes('�') && !/[À-ÿ]/u.test(fixed)) {
      return fixed
    }
  } catch {
    // Keep the original name.
  }
  return name
}
