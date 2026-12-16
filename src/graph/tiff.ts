/**
 * A baseline TIFF 6.0 writer for RGB pictures: one strip, no compression, with the
 * resolution stored so journals and layout programs read the intended dpi.
 * Layout from the TIFF Revision 6.0 specification (Adobe, 1992), Part 1, sections 2 and 6.
 */
export function encodeTiff(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, dpi: number): Uint8Array {
  const pixels = width * height;
  const entries = 12;
  const ifdOffset = 8;
  const ifdSize = 2 + entries * 12 + 4;
  const bpsOffset = ifdOffset + ifdSize; // 3 × SHORT
  const resOffset = bpsOffset + 6; // two RATIONALs
  const dataOffset = resOffset + 16;
  const out = new Uint8Array(dataOffset + pixels * 3);
  const dv = new DataView(out.buffer);
  // Little-endian header.
  out[0] = 0x49;
  out[1] = 0x49;
  dv.setUint16(2, 42, true);
  dv.setUint32(4, ifdOffset, true);
  let p = ifdOffset;
  dv.setUint16(p, entries, true);
  p += 2;
  const SHORT = 3, LONG = 4, RATIONAL = 5;
  const tag = (id: number, type: number, count: number, value: number) => {
    dv.setUint16(p, id, true);
    dv.setUint16(p + 2, type, true);
    dv.setUint32(p + 4, count, true);
    if (type === SHORT && count === 1) dv.setUint16(p + 8, value, true);
    else dv.setUint32(p + 8, value, true);
    p += 12;
  };
  // Tags must be in ascending order.
  tag(256, LONG, 1, width); // ImageWidth
  tag(257, LONG, 1, height); // ImageLength
  tag(258, SHORT, 3, bpsOffset); // BitsPerSample 8,8,8
  tag(259, SHORT, 1, 1); // Compression: none
  tag(262, SHORT, 1, 2); // PhotometricInterpretation: RGB
  tag(273, LONG, 1, dataOffset); // StripOffsets
  tag(277, SHORT, 1, 3); // SamplesPerPixel
  tag(278, LONG, 1, height); // RowsPerStrip
  tag(279, LONG, 1, pixels * 3); // StripByteCounts
  tag(282, RATIONAL, 1, resOffset); // XResolution
  tag(283, RATIONAL, 1, resOffset + 8); // YResolution
  tag(296, SHORT, 1, 2); // ResolutionUnit: inch
  dv.setUint32(p, 0, true); // no next IFD
  for (let k = 0; k < 3; k++) dv.setUint16(bpsOffset + k * 2, 8, true);
  dv.setUint32(resOffset, Math.round(dpi), true);
  dv.setUint32(resOffset + 4, 1, true);
  dv.setUint32(resOffset + 8, Math.round(dpi), true);
  dv.setUint32(resOffset + 12, 1, true);
  for (let i = 0, o = dataOffset; i < pixels; i++, o += 3) {
    out[o] = rgba[i * 4];
    out[o + 1] = rgba[i * 4 + 1];
    out[o + 2] = rgba[i * 4 + 2];
  }
  return out;
}
