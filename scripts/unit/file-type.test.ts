// Prueba de detectFileType e isAllowedUpload (src/lib/storage-utils.ts): npm run test:unit.
import { test } from "node:test"
import assert from "node:assert/strict"
import { FILE_HEAD_BYTES, detectFileType, isAllowedUpload } from "../../src/lib/storage-utils.ts"

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)))

const dicom = () => {
  const b = new Uint8Array(FILE_HEAD_BYTES)
  b.set(bytes("DICM"), 128)
  return b
}

test("reconoce cada tipo permitido por sus primeros bytes", () => {
  assert.equal(detectFileType(bytes([0xff, 0xd8, 0xff, 0xe0], "JFIF")), "image/jpeg")
  assert.equal(detectFileType(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])), "image/png")
  assert.equal(detectFileType(bytes("RIFF", [0x24, 0, 0, 0], "WEBPVP8 ")), "image/webp")
  assert.equal(detectFileType(bytes("%PDF-1.7\n")), "application/pdf")
  assert.equal(detectFileType(dicom()), "application/dicom")
})

test("lo disfrazado no pasa", () => {
  assert.equal(detectFileType(bytes("<!DOCTYPE html><script>")), null, "HTML renombrado a .pdf")
  assert.equal(detectFileType(bytes("MZ", [0x90, 0])), null, "ejecutable de Windows")
  assert.equal(detectFileType(bytes("PK", [3, 4])), null, "zip")
  assert.equal(detectFileType(bytes("RIFF", [0, 0, 0, 0], "WAVE")), null, "RIFF que no es WEBP")
  assert.equal(detectFileType(new Uint8Array(FILE_HEAD_BYTES)), null, "DICOM sin la marca DICM")
})

test("un archivo vacío o cortado no rompe", () => {
  assert.equal(detectFileType(new Uint8Array(0)), null)
  assert.equal(detectFileType(bytes([0xff, 0xd8])), null)
  assert.equal(detectFileType(bytes("%PD")), null)
})

test("octet-stream solo con extensión .dcm", () => {
  assert.equal(isAllowedUpload("application/octet-stream", "estudio.dcm"), true)
  assert.equal(isAllowedUpload("", "ESTUDIO.DCM"), true)
  assert.equal(isAllowedUpload("application/octet-stream", "foto.exe"), false)
  assert.equal(isAllowedUpload("application/octet-stream", "sin-extension"), false)
  assert.equal(isAllowedUpload("image/png", "rx.png"), true)
  assert.equal(isAllowedUpload("application/pdf", "informe.pdf"), true)
  assert.equal(isAllowedUpload("text/html", "x.pdf"), false)
})
