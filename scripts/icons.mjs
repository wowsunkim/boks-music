import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
const svg = await readFile('assets/icon.svg');
const sizes = [16,24,32,48,64,128,256];
const pngs = await Promise.all(sizes.map(size => sharp(svg).resize(size,size).png().toBuffer()));
await writeFile('assets/icon.png', pngs.at(-1));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1,2); header.writeUInt16LE(sizes.length,4);
let offset = header.length;
sizes.forEach((size,i) => { const p=6+i*16; header[p]=size===256?0:size; header[p+1]=header[p]; header.writeUInt16LE(1,p+4); header.writeUInt16LE(32,p+6); header.writeUInt32LE(pngs[i].length,p+8); header.writeUInt32LE(offset,p+12); offset+=pngs[i].length; });
await writeFile('assets/icon.ico',Buffer.concat([header,...pngs]));
// macOS: PNG entries by type code (size in pixels), each with its own length, after the file header.
const macIcons = await Promise.all([['ic11',32],['ic12',64],['ic07',128],['ic13',256],['ic08',256],['ic14',512],['ic09',512],['ic10',1024]].map(async ([type,size]) => {
  const png = await sharp(svg,{density:72*size/64}).resize(size,size).png().toBuffer(), head = Buffer.alloc(8);
  head.write(type,0,'ascii'); head.writeUInt32BE(png.length+8,4); return Buffer.concat([head,png]);
}));
const macHeader = Buffer.alloc(8), macBody = Buffer.concat(macIcons);
macHeader.write('icns',0,'ascii'); macHeader.writeUInt32BE(macBody.length+8,4);
await writeFile('assets/icon.icns',Buffer.concat([macHeader,macBody]));
