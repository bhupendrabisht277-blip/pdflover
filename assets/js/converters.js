/* PDFMINT converters — everything runs in the browser with pdf-lib / pdf.js / JSZip.
   No file is uploaded anywhere. */
'use strict';
const PL = window.PDFLib;
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const downloadBlob = (blob, name) => {
  try {
    if (typeof URL === 'undefined' || !URL.createObjectURL) return; // headless/test envs
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  } catch (e) { /* download button still works */ }
};
const bytesToBlob = (bytes, type='application/pdf') => new Blob([bytes], {type});
const baseName = f => f.name.replace(/\.[^.]+$/, '');
const readBuf = f => f.arrayBuffer ? f.arrayBuffer() : new Promise((res, rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=()=>rej(r.error); r.readAsArrayBuffer(f); });
const readText = f => f.text ? f.text() : new Promise((res, rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=()=>rej(r.error); r.readAsText(f); });
const loadPdfDoc = async bytes => PL.PDFDocument.load(bytes, {ignoreEncryption:false});
const pdfjsDoc = async bytes => pdfjsLib.getDocument({data: bytes.slice(0)}).promise;

async function extractPagesText(bytes){
  const doc = await pdfjsDoc(bytes); const pages = [];
  for(let i=1;i<=doc.numPages;i++){
    const p = await doc.getPage(i);
    const tc = await p.getTextContent();
    pages.push(tc.items.map(it=>it.str).join(' '));
  }
  await doc.destroy();
  return pages;
}
async function renderPageImage(bytes, pageNum, format, scaleOpt){
  const doc = await pdfjsDoc(bytes);
  const page = await doc.getPage(pageNum);
  const scale = scaleOpt || 3, vp = page.getViewport({scale}); /* max quality: 216 DPI render */
  const canvas = document.createElement('canvas');
  canvas.width = vp.width; canvas.height = vp.height;
  await page.render({canvasContext: canvas.getContext('2d'), viewport: vp}).promise;
  await doc.destroy();
  return new Promise(res => canvas.toBlob(b => res(b), format==='jpg'?'image/jpeg':'image/png', 1.0)); /* JPEG at max quality 1.0; PNG is lossless */
}
function zipDownload(files, zipName, opts){ // files: [{name, blob|bytes}]
  const zip = new JSZip();
  const zipOpts = opts && opts.compression === 'DEFLATE' ? {compression:'DEFLATE', compressionOptions:{level:6}} : opts && opts.compression === 'STORE' ? {compression:'STORE'} : null;
  for(const f of files){ if(zipOpts) zip.file(f.name, f.blob || f.bytes, zipOpts); else zip.file(f.name, f.blob || f.bytes); }
  return zip.generateAsync({type:'blob'}).then(b => ({blob:b, filename:zipName}));
}
/* --- Office (text-based) --- */
function makeDocx(lines, title){
  const zip = new JSZip();
  zip.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml','<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    lines.map(l=>'<w:p><w:r><w:t xml:space="preserve">'+esc(l)+'</w:t></w:r></w:p>').join('') +
    '</w:body></w:document>');
  return zip.generateAsync({type:'blob'});
}
function makeXlsx(rows){
  const zip = new JSZip();
  const col = n => {let s='';n++;while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=Math.floor((n-1)/26);}return s;};
  const sheet = '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
    rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((c,j)=>'<c r="'+col(j)+(i+1)+'" t="inlineStr"><is><t>'+esc(String(c))+'</t></is></c>').join('')+'</row>').join('') +
    '</sheetData></worksheet>';
  zip.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml','<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  zip.file('xl/worksheets/sheet1.xml', sheet);
  return zip.generateAsync({type:'blob'});
}
function makePptx(slides){
  const zip = new JSZip();
  const slideXml = t => '<?xml version="1.0"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="9144000" cy="6858000"/><a:chOff x="0" y="0"/><a:chExt cx="9144000" cy="6858000"/></a:xfrm></p:grpSpPr><p:sp><p:nvSpPr><p:cNvPr id="2" name="Text"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="457200" y="457200"/><a:ext cx="8229600" cy="5943600"/></a:xfrm></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>'+esc(t)+'</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>';
  zip.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' + slides.map((_,i)=>'<Override PartName="/ppt/slides/slide'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>').join('') + '</Types>');
  zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>');
  zip.file('ppt/presentation.xml','<?xml version="1.0"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+slides.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join('')+'</p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>');
  zip.file('ppt/_rels/presentation.xml.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>' + slides.map((_,i)=>'<Relationship Id="rId'+(i+2)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide'+(i+1)+'.xml"/>').join('') + '</Relationships>');
  slides.forEach((t,i)=>{
    zip.file('ppt/slides/slide'+(i+1)+'.xml', slideXml(t));
    zip.file('ppt/slides/_rels/slide'+(i+1)+'.xml.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>');
  });
  return zip.generateAsync({type:'blob'});
}
async function officeText(file){
  const zip = await JSZip.loadAsync(await readBuf(file));
  const name = file.name.toLowerCase();
  const texts = [];
  if(name.endsWith('.docx')){
    const xml = await zip.file('word/document.xml').async('string');
    const doc = new DOMParser().parseFromString(xml,'text/xml');
    doc.querySelectorAll('w\\:t, t').forEach(n=>texts.push(n.textContent));
    return texts.join(' ');
  }
  if(name.endsWith('.xlsx')){
    const xml = await zip.file('xl/sharedStrings.xml')?.async('string').catch(()=>null) || '';
    const doc = new DOMParser().parseFromString(xml,'text/xml');
    doc.querySelectorAll('t').forEach(n=>texts.push(n.textContent));
    return texts.join(' ');
  }
  if(name.endsWith('.pptx')){
    for(const k of Object.keys(zip.files).filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k))){
      const xml = await zip.file(k).async('string');
      const doc = new DOMParser().parseFromString(xml,'text/xml');
      const parts=[]; doc.querySelectorAll('a\\:t, t').forEach(n=>parts.push(n.textContent));
      texts.push(parts.join(' '));
    }
    return texts.join('\n');
  }
  return await readText(file);
}
function makeEpub(pages, title, author){
  const zip = new JSZip();
  zip.file('mimetype','application/epub+zip',{compression:'STORE'});
  zip.file('META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const chapters = pages.map((t,i)=>'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Page '+(i+1)+'</title></head><body><h1>Page '+(i+1)+'</h1><p>'+esc(t).replace(/\n/g,'</p><p>')+'</p></body></html>');
  chapters.forEach((c,i)=>zip.file('OEBPS/chapter'+(i+1)+'.xhtml', c));
  zip.file('OEBPS/content.opf','<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" unique-identifier="id" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>'+esc(title)+'</dc:title><dc:creator>'+esc(author||'PDFMINT')+'</dc:creator><dc:language>en</dc:language><dc:identifier id="id">pdf-lover-'+Date.now()+'</dc:identifier></metadata><manifest>' + chapters.map((_,i)=>'<item id="ch'+(i+1)+'" href="chapter'+(i+1)+'.xhtml" media-type="application/xhtml+xml"/>').join('') + '</manifest><spine>' + chapters.map((_,i)=>'<itemref idref="ch'+(i+1)+'"/>').join('') + '</spine></package>');
  zip.file('OEBPS/toc.ncx','<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="pdf-lover"/></head><docTitle><text>'+esc(title)+'</text></docTitle><navMap>' + chapters.map((_,i)=>'<navPoint id="np'+(i+1)+'" playOrder="'+(i+1)+'"><navLabel><text>Page '+(i+1)+'</text></navLabel><content src="chapter'+(i+1)+'.xhtml"/></navPoint>').join('') + '</navMap></ncx>');
  return zip.generateAsync({type:'blob'});
}
async function epubText(file){
  const zip = await JSZip.loadAsync(await readBuf(file));
  const out = [];
  for(const k of Object.keys(zip.files).filter(k=>/\.(xhtml|html|htm)$/i.test(k)).sort()){
    const html = await zip.file(k).async('string');
    const doc = new DOMParser().parseFromString(html,'text/html');
    out.push(doc.body ? doc.body.innerText : '');
  }
  return out.join('\n\n');
}
async function textToPdfDoc(lines, title, size){
  const doc = await PL.PDFDocument.create();
  const font = await doc.embedFont(PL.StandardFonts.Helvetica);
  const bold = await doc.embedFont(PL.StandardFonts.HelveticaBold);
  const fs = size || 11;
  if(title) { const p = doc.addPage([595,842]); p.drawText(title,{x:50,y:780,size:18,font:bold}); }
  let page = doc.addPage([595,842]); let y = 790;
  const wrap = (text, size, fnt, maxW) => {
    const words = String(text).split(/\s+/); let line='';
    const lines=[];
    for(const w of words){ const t = line?line+' '+w:w; if(fnt.widthOfTextAtSize(t,size)>maxW){lines.push(line);line=w;} else line=t; }
    if(line) lines.push(line); return lines;
  };
  for(const raw of lines){
    for(const ln of wrap(raw, fs, font, 495)){
      if(y < 50){ page = doc.addPage([595,842]); y = 790; }
      page.drawText(ln,{x:50,y,size:fs,font}); y -= fs + 5;
    }
    y -= 6;
  }
  return doc;
}
/* --- New PDF tools (Header & Footer / Flatten / Metadata / Resize Pages) --- */
async function headerFooterPdf(bytes, o){
  const header = (o.header || '').trim(), footer = (o.footer || '').trim();
  if(!header && !footer) throw new Error('Enter a header or footer text.');
  const doc = await loadPdfDoc(bytes);
  const font = await doc.embedFont(PL.StandardFonts.Helvetica);
  const size = parseInt(o.size || '12', 10) || 12;
  const pos = o.position || 'Both';
  const scope = o.pages || 'All pages';
  let stamped = 0;
  const all = doc.getPages();
  for(let pi = 0; pi < all.length; pi++){
    if(scope === 'First page only' && pi !== 0) continue;
    if(scope === 'Last page only' && pi !== all.length - 1) continue;
    const p = all[pi];
    stamped++;
    const w = p.getWidth(), h = p.getHeight();
    if(header && pos !== 'Footer only'){
      const tw = font.widthOfTextAtSize(header, size);
      p.drawText(header, {x: Math.max(20, (w - tw) / 2), y: h - 30, size, font, color: PL.rgb(0.3, 0.3, 0.3)});
    }
    if(footer && pos !== 'Header only'){
      const tw = font.widthOfTextAtSize(footer, size);
      p.drawText(footer, {x: Math.max(20, (w - tw) / 2), y: 20, size, font, color: PL.rgb(0.3, 0.3, 0.3)});
    }
  }
  return {bytes: await doc.save(), msg: 'Header/footer added to ' + stamped + ' page(s) (' + scope.toLowerCase() + ').'};
}
async function flattenPdf(bytes){
  const doc = await loadPdfDoc(bytes);
  const form = doc.getForm();
  const count = form.getFields().length;
  form.flatten();
  return {bytes: await doc.save(), msg: count ? ('Flattened ' + count + ' form field(s) — values are now permanent text.') : 'This PDF has no form fields — re-saved as-is.'};
}
async function editMetadataPdf(bytes, o){
  const doc = await loadPdfDoc(bytes);
  const set = [];
  if((o.title || '').trim()){ doc.setTitle(o.title.trim()); set.push('title'); }
  if((o.author || '').trim()){ doc.setAuthor(o.author.trim()); set.push('author'); }
  if((o.subject || '').trim()){ doc.setSubject(o.subject.trim()); set.push('subject'); }
  if((o.keywords || '').trim()){ doc.setKeywords(o.keywords.split(',').map(s=>s.trim()).filter(Boolean)); set.push('keywords'); }
  if(!set.length) throw new Error('Enter at least one metadata value (title, author, subject or keywords).');
  return {bytes: await doc.save(), msg: 'Metadata updated: ' + set.join(', ') + '.'};
}
const PAGE_SIZES = {'A4':[595.28,841.89],'Letter':[612,792],'Legal':[612,1008],'A5':[419.53,595.28]};
async function resizePdfPages(bytes, sizeName){
  const size = PAGE_SIZES[sizeName] || PAGE_SIZES.A4;
  const src = await loadPdfDoc(bytes);
  const out = await PL.PDFDocument.create();
  const n = src.getPageCount();
  for(let i=0;i<n;i++){
    const p = src.getPages()[i];
    const embedded = await out.embedPdf(src, [i]);
    const s = Math.min(size[0]/p.getWidth(), size[1]/p.getHeight());
    const w = p.getWidth()*s, h = p.getHeight()*s;
    const pg = out.addPage(size);
    pg.drawPage(embedded[0], {x:(size[0]-w)/2, y:(size[1]-h)/2, width:w, height:h});
  }
  return {bytes: await out.save(), msg: 'Resized ' + n + ' page(s) to ' + sizeName + ' (' + size[0] + ' x ' + size[1] + ' pt).'};
}
/* --- Audio tools: Web Audio decode + WAV encode; MP3 via lamejs (lazy CDN load) --- */
function encodeWav(ab, bits){
  bits = bits === 24 ? 24 : 16; /* 16-bit default — existing callers pass nothing */
  const bytesPerSample = bits / 8;
  const numCh = ab.numberOfChannels, sr = ab.sampleRate, len = ab.length;
  const blockAlign = numCh * bytesPerSample, dataSize = len * blockAlign;
  const buf = new ArrayBuffer(44 + dataSize);
  const v = new DataView(buf);
  const wstr = (off, s) => { for(let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  wstr(0, 'RIFF'); v.setUint32(4, 36 + dataSize, true); wstr(8, 'WAVE'); wstr(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, numCh, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * blockAlign, true); v.setUint16(32, blockAlign, true); v.setUint16(34, bits, true);
  wstr(36, 'data'); v.setUint32(40, dataSize, true);
  const chans = [];
  for(let c = 0; c < numCh; c++) chans.push(ab.getChannelData(c));
  let off = 44;
  for(let i = 0; i < len; i++) for(let c = 0; c < numCh; c++){
    const s = Math.max(-1, Math.min(1, chans[c][i]));
    if(bits === 24){
      const n = Math.round(s * 8388607);
      v.setUint8(off, n & 0xFF); v.setUint8(off + 1, (n >> 8) & 0xFF); v.setUint8(off + 2, (n >> 16) & 0xFF);
      off += 3;
    } else {
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true); off += 2;
    }
  }
  return buf;
}
/* Upsample audio to a higher sample rate (and bit depth). Resampling adds no new detail. */
async function upscaleAudio(bytes, opts){
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) throw new Error('Web Audio is not supported in this browser.');
  const ctx = new AC();
  try{
    const ab = await ctx.decodeAudioData(bytes.slice(0));
    const targetSr = (opts && opts.sampleRate) ? parseInt(opts.sampleRate, 10) : 48000;
    const bits = (opts && opts.bits) === 24 ? 24 : 16;
    if(targetSr && targetSr !== ab.sampleRate && Math.ceil(ab.duration * targetSr) > 60000000){
      throw new Error('This audio is too long to upsample to ' + targetSr + ' Hz in the browser — try a lower sample rate or a shorter clip.');
    }
    let out = ab;
    if(targetSr && targetSr !== ab.sampleRate){
      const off = new OfflineAudioContext(ab.numberOfChannels, Math.max(1, Math.ceil(ab.duration * targetSr)), targetSr);
      const src = off.createBufferSource(); src.buffer = ab; src.connect(off.destination); src.start();
      out = await off.startRendering();
    }
    return {bytes: encodeWav(out, bits), msg: 'Upsampled to ' + out.sampleRate + ' Hz, ' + bits + '-bit PCM (' + out.numberOfChannels + ' ch). No new detail is added — the sound is unchanged, only the file format is higher-resolution.'};
  } finally { if(ctx.close) ctx.close(); }
}
async function audioToWav(bytes, opts){
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) throw new Error('Web Audio is not supported in this browser.');
  const ctx = new AC();
  try{
    const ab = await ctx.decodeAudioData(bytes.slice(0));
    let out = ab;
    const targetSr = opts && opts.sampleRate ? parseInt(opts.sampleRate, 10) : 0;
    const targetCh = opts && opts.channels ? parseInt(opts.channels, 10) : 0;
    if((targetSr && targetSr !== ab.sampleRate) || (targetCh && targetCh !== ab.numberOfChannels)){
      const sr = targetSr || ab.sampleRate;
      const ch = targetCh || ab.numberOfChannels;
      const off = new OfflineAudioContext(ch, Math.max(1, Math.ceil(ab.duration * sr)), sr);
      const src = off.createBufferSource(); src.buffer = ab; src.connect(off.destination); src.start();
      out = await off.startRendering();
    }
    return {bytes: encodeWav(out), msg: 'Converted to WAV (' + out.numberOfChannels + ' ch, ' + out.sampleRate + ' Hz, 16-bit PCM).'};
  } finally { if(ctx.close) ctx.close(); }
}
async function wavToMp3(bytes, kbps){
  if(!window.lamejs){
    await new Promise((res, rej)=>{
      const s=document.createElement('script');
      s.src='https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js';
      s.onload=res; s.onerror=()=>rej(new Error('lamejs could not be loaded — MP3 encoding needs an internet connection.'));
      document.head.appendChild(s);
    });
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) throw new Error('Web Audio is not supported in this browser.');
  const ctx = new AC();
  try{
    const ab = await ctx.decodeAudioData(bytes.slice(0));
    const ch = ab.numberOfChannels, sr = ab.sampleRate;
    const enc = new window.lamejs.Mp3Encoder(ch, sr, kbps || 128);
    const to16 = fl => { const out = new Int16Array(fl.length); for(let i = 0; i < fl.length; i++){ const s = Math.max(-1, Math.min(1, fl[i])); out[i] = s < 0 ? s * 0x8000 : s * 0x7FFF; } return out; };
    const chunks = [], block = 1152;
    const left = to16(ab.getChannelData(0));
    const right = ch > 1 ? to16(ab.getChannelData(1)) : null;
    for(let i = 0; i < left.length; i += block){
      const l = left.subarray(i, i + block);
      const chunk = right ? enc.encodeBuffer(l, right.subarray(i, i + block)) : enc.encodeBuffer(l);
      if(chunk.length) chunks.push(chunk);
    }
    const end = enc.flush();
    if(end.length) chunks.push(end);
    let total = 0; chunks.forEach(c => total += c.length);
    const out = new Uint8Array(total); let off = 0; chunks.forEach(c => { out.set(c, off); off += c.length; });
    return {bytes: out, msg: 'Converted to MP3 (' + (kbps || 128) + ' kbps, ' + ch + ' ch, ' + sr + ' Hz).'};
  } finally { if(ctx.close) ctx.close(); }
}
/* --- Archive: unzip --- */
async function unzipFiles(bytes){
  const zip = await JSZip.loadAsync(bytes);
  const out = [];
  for(const k of Object.keys(zip.files)){
    const f = zip.files[k];
    if(f.dir) continue;
    out.push({name: k, blob: new Blob([await f.async('uint8array')])});
  }
  if(!out.length) throw new Error('This ZIP file is empty.');
  return out;
}
/* --- Archive: unrar (lazy, needs internet) --- */
async function unrarFiles(bytes, password){
  const mod = await import('/assets/vendor/unrar/index.esm.js');
  const wasmBinary = await (await fetch('/assets/vendor/unrar/js/unrar.wasm')).arrayBuffer();
  const extractor = await mod.createExtractorFromData({data: bytes, wasmBinary, password: password || ''});
  const extracted = extractor.extract();
  const out = [];
  for(const f of extracted.files){
    if(f.fileHeader.flags.directory) continue;
    if(!f.extraction) continue;
    out.push({name: f.fileHeader.name, blob: new Blob([f.extraction])});
  }
  if(!out.length) throw new Error('This RAR file is empty or could not be extracted.');
  return out;
}
/* --- Colour helpers --- */
function hexToRgb(hex){
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
  if(!m) return null;
  const n = parseInt(m[1], 16);
  return {r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255};
}
function rgbToHex(r, g, b){
  const h = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}
function rgbToHsl(r, g, b){
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  if(max !== min){
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if(max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if(max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return {h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100)};
}
function hslToRgb(h, s, l){
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if(h < 60){ r = c; g = x; } else if(h < 120){ r = x; g = c; } else if(h < 180){ g = c; b = x; }
  else if(h < 240){ g = x; b = c; } else if(h < 300){ r = x; b = c; } else { r = c; b = x; }
  return {r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255)};
}
/* --- Unit converter (SI base factors) --- */
const UNIT_FACTORS = {
  Length: {mm: 0.001, cm: 0.01, m: 1, km: 1000, inch: 0.0254, foot: 0.3048, yard: 0.9144, mile: 1609.344},
  Weight: {mg: 0.000001, g: 0.001, kg: 1, tonne: 1000, oz: 0.028349523125, lb: 0.45359237},
  Volume: {ml: 0.001, l: 1, m3: 1000, cup: 0.2365882365, pint: 0.473176473, gallon: 3.785411784, 'fl oz': 0.0295735295625},
  Speed: {'m/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 0.514444},
  Area: {m2: 1, km2: 1000000, hectare: 10000, acre: 4046.8564224, 'sq ft': 0.09290304, 'sq in': 0.00064516},
  Time: {ms: 0.001, s: 1, min: 60, hour: 3600, day: 86400, week: 604800}
};
function convertUnit(category, value, from, to){
  if(category === 'Temperature'){
    const toC = from === 'Celsius' ? value : from === 'Fahrenheit' ? (value - 32) * 5 / 9 : value - 273.15;
    return to === 'Celsius' ? toC : to === 'Fahrenheit' ? toC * 9 / 5 + 32 : toC + 273.15;
  }
  const table = UNIT_FACTORS[category];
  if(!table || !(from in table) || !(to in table)) throw new Error('Unknown unit for ' + category + '.');
  return value * table[from] / table[to];
}
/* OCR (optional, lazy): loads Tesseract.js from CDN only when the user opens OCR. */
async function ocrPdf(bytes, onProgress, lang){
  if(!window.Tesseract){
    await new Promise((res, rej)=>{
      const s=document.createElement('script');
      s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload=res; s.onerror=()=>rej(new Error('Tesseract.js could not be loaded — OCR needs an internet connection.'));
      document.head.appendChild(s);
    });
  }
  const doc = await pdfjsDoc(bytes); const out=[];
  for(let i=1;i<=doc.numPages;i++){
    onProgress && onProgress(i, doc.numPages);
    const blob = await renderPageImage(bytes, i, 'png');
    const r = await window.Tesseract.recognize(blob, lang || 'eng');
    out.push('--- Page '+i+' ---\n' + (r.data.text||'').trim());
  }
  await doc.destroy();
  return out.join('\n\n');
}
/* --- Upscale tools: image sharpen, PDF re-render, GIF frame upscale, SVG vectorize --- */
function loadScript(src){
  if(document.querySelector('script[src="' + src + '"]')) return Promise.resolve();
  return new Promise((res, rej)=>{
    const s = document.createElement('script');
    s.src = src; s.onload = res;
    s.onerror = () => rej(new Error('Could not load ' + src + ' — check your internet connection.'));
    document.head.appendChild(s);
  });
}
/* Unsharp-mask sharpen on a canvas in place. amount 1 = full, 0.5 = mild. */
/* Fast unsharp-mask sharpen via canvas compositing (GPU-accelerated).
   The old per-pixel convolution loop froze phones on large photos (a 2x phone photo is ~48M pixels) — this does the same job with no giant JS buffers. */
function sharpenCanvas(canvas, amount){
  if(!amount) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const blur = document.createElement('canvas'); blur.width = w; blur.height = h;
  const bctx = blur.getContext('2d');
  if(!('filter' in bctx)) return; // very old browser: skip sharpening rather than distort the image
  const radius = Math.max(1, Math.round(Math.min(w, h) / 1000));
  bctx.filter = 'blur(' + radius + 'px)';
  bctx.drawImage(canvas, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = Math.min(1, amount);
  ctx.drawImage(blur, 0, 0);
  ctx.restore();
}
/* --- Real AI upscaling: UpscalerJS 1.0.0 + TensorFlow.js 4.22.0 + ESRGAN-slim 2x/3x/4x ---
   All files vendored locally under assets/vendor/upscaler/ (no CDN, no API key, no backend).
   The model runs a real ESRGAN neural network in the browser. It is NEVER faked: if the
   library or the model fails to load, or the AI run throws, this throws a clear error and
   the caller must show it — never silently return a canvas-smoothed image as "AI".
   SPEED: one Upscaler is cached per native scale (2/3/4). upscaleImageAI picks the
   smallest native model that covers the needed scale (needed = target / input longest
   side) — a 2x request runs the x2 model (1/4 the pixels of x4), not x4-then-downscale.
   patchSize stays 128 on every scale (safe on phones — a bigger patch risks OOM). */
const AI_MODEL_PATHS = {2:'/assets/vendor/upscaler/models/x2/model.json',3:'/assets/vendor/upscaler/models/x3/model.json',4:'/assets/vendor/upscaler/models/x4/model.json'};
const AI_MODEL_GLOBALS = {2:'ESRGANSlim2x',3:'ESRGANSlim3x',4:'ESRGANSlim4x'};
const AI_MODEL_SCRIPTS = {2:'esrgan-slim-x2.min.js',3:'esrgan-slim-x3.min.js',4:'esrgan-slim-x4.min.js'};
let _aiLibPromise = null;
const _aiUpscalerPromises = {};
function loadAILibs(){
  if(!_aiLibPromise){
    _aiLibPromise = (async()=>{
      await loadScript('/assets/vendor/upscaler/tf.min.js');
      await loadScript('/assets/vendor/upscaler/default-model.min.js');
      await loadScript('/assets/vendor/upscaler/upscaler.min.js');
    })().catch(e=>{ _aiLibPromise = null; throw e; });
  }
  return _aiLibPromise;
}
async function _createAIUpscaler(scale){
  await loadAILibs();
  await loadScript('/assets/vendor/upscaler/' + AI_MODEL_SCRIPTS[scale]);
  const tf = window.tf, Upscaler = window.Upscaler, def = window[AI_MODEL_GLOBALS[scale]];
  if(!tf || !Upscaler || !def) throw new Error('AI library load nahi hui (tf/Upscaler/model missing).');
  await tf.ready();
  // Same RDN definition as the package ships, only the model path points at our local copy.
  const modelDef = Object.assign({}, def, {
    path: AI_MODEL_PATHS[scale],
    _internals: Object.assign({}, def._internals, {path: AI_MODEL_PATHS[scale]})
  });
  return new Upscaler({model: modelDef});
}
function getAIUpscaler(scale){
  scale = (scale===2||scale===3||scale===4) ? scale : 4;
  if(!_aiUpscalerPromises[scale]){
    _aiUpscalerPromises[scale] = _createAIUpscaler(scale).catch(e=>{
      delete _aiUpscalerPromises[scale];
      throw new Error('AI model load nahi hua — Smooth/Balanced try karo.');
    });
  }
  return _aiUpscalerPromises[scale];
}
/* Fire-and-forget background load of the x2 model (the common case). Never throws:
   a failed preload only means the first Convert loads the model then, as before. */
function preloadAIUpscaler(){
  getAIUpscaler(2).catch(()=>{});
}
/* Smallest native model covering the needed scale (target / input longest side). */
function aiScaleFor(needed){
  if(!needed || !(needed > 0)) return 4;
  if(needed <= 2) return 2;
  if(needed <= 3) return 3;
  return 4;
}
/* Run the ESRGAN model at its native scale (2x/3x/4x, tiled: patchSize 128 + padding 4
   so memory stays bounded) on an image element; returns a canvas at native scale.
   Pass `needed` = targetLongestSide / inputLongestSide so the right model is picked;
   without it, x4 is used (old behaviour). onProgress receives 0..1. */
async function upscaleImageAI(img, onProgress, needed){
  let upscaler;
  try{ upscaler = await getAIUpscaler(aiScaleFor(needed)); }
  catch(e){ throw e; }
  let tensor;
  try{
    tensor = await upscaler.upscale(img, {
      output: 'tensor',
      patchSize: 128,
      padding: 4,
      progress: (amount)=>{
        if(!onProgress || typeof amount !== 'number') return;
        const r = amount > 1 ? amount / 100 : amount; // tolerate 0..1 or 0..100
        onProgress(Math.max(0, Math.min(1, r)));
      }
    });
  }catch(e){
    console.error('AI upscale failed:', e);
    throw new Error('AI upscale fail ho gaya — Smooth/Balanced try karo.');
  }
  try{
    const cv = document.createElement('canvas');
    cv.width = tensor.shape[1]; cv.height = tensor.shape[0];
    // Model output is float32 in [0,255]; toPixels only accepts float32 in [0,1]
    // or int32 in [0,255] — clip and convert to int first.
    const clipped = tensor.clipByValue(0, 255);
    const intTensor = clipped.toInt();
    clipped.dispose();
    try{
      await window.tf.browser.toPixels(intTensor, cv);
    }finally{
      try{ intTensor.dispose(); }catch(e){}
    }
    return cv;
  }finally{
    try{ tensor.dispose(); }catch(e){}
  }
}
/* Re-render every PDF page at a higher DPI and rebuild the PDF from page images.
   Pages become images, so text is no longer selectable and the file gets bigger. */
async function upscalePdf(bytes, dpi, quality, onProgress){
  const scale = (dpi || 300) / 72;
  const q = quality == null ? 1.0 : quality;
  const doc = await pdfjsDoc(bytes);
  const out = await PL.PDFDocument.create();
  const n = doc.numPages;
  for(let i = 1; i <= n; i++){
    const page = await doc.getPage(i);
    const vp = page.getViewport({scale});
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
    await page.render({canvasContext: canvas.getContext('2d'), viewport: vp}).promise;
    const blob = await new Promise(res => canvas.toBlob(b => res(b), 'image/jpeg', q));
    if(!blob) throw new Error('Could not render page ' + i + '.');
    const img = await out.embedJpg(await blob.arrayBuffer());
    const w = img.width / scale, h = img.height / scale;
    const p = out.addPage([w, h]);
    p.drawImage(img, {x: 0, y: 0, width: w, height: h});
    onProgress && onProgress(i, n);
  }
  await doc.destroy();
  return {bytes: await out.save(), msg: 'Re-rendered ' + n + ' page(s) at ' + (dpi || 300) + ' DPI (JPEG quality ' + Math.round(q * 100) + '%). Pages are now images — text is not selectable.'};
}
/* Upscale an animated GIF frame by frame: composite each frame (honouring disposal),
   upscale it on canvas, re-encode with gif.js. Transparent areas become white. */
async function upscaleGif(bytes, opts, onProgress){
  const scale = (opts && opts.scale) || 2;
  const mode = (opts && opts.mode) || 'Smooth';
  await loadScript('/assets/vendor/gifuct/gifuct.bundle.js');
  if(!window.Gifuct) throw new Error('GIF decoder could not be loaded.');
  const gif = window.Gifuct.parseGIF(bytes.slice(0));
  const W = gif.lsd.width, H = gif.lsd.height;
  if(!W || !H) throw new Error('Could not read this GIF.');
  const frames = window.Gifuct.decompressFrames(gif, true);
  if(!frames.length) throw new Error('No frames found in this GIF.');
  if(frames.length > 300) throw new Error('This GIF has ' + frames.length + ' frames — too many to upscale in the browser (max 300).');
  const ow = W * scale, oh = H * scale;
  if(ow > 4000 || oh > 4000) throw new Error('Upscaled GIF would be larger than 4000 px on a side — try 2x instead.');
  await loadScript('/assets/vendor/gifjs/gif.js');
  if(!window.GIF) throw new Error('GIF encoder could not be loaded.');
  const enc = new window.GIF({workers: 2, quality: 10, width: ow, height: oh, repeat: 0, background: '#ffffff', workerScript: '/assets/vendor/gifjs/gif.worker.js'});
  const full = document.createElement('canvas'); full.width = W; full.height = H;
  const fctx = full.getContext('2d');
  const snap = document.createElement('canvas'); snap.width = W; snap.height = H;
  const sctx = snap.getContext('2d');
  const patch = document.createElement('canvas');
  const pctx = patch.getContext('2d');
  const up = document.createElement('canvas'); up.width = ow; up.height = oh;
  const uctx = up.getContext('2d');
  for(let i = 0; i < frames.length; i++){
    const fr = frames[i], d = fr.dims;
    if(fr.disposalType === 3){ sctx.clearRect(0, 0, W, H); sctx.drawImage(full, 0, 0); }
    patch.width = d.width; patch.height = d.height;
    pctx.putImageData(new ImageData(fr.patch, d.width, d.height), 0, 0);
    fctx.drawImage(patch, d.left, d.top);
    uctx.fillStyle = '#ffffff'; uctx.fillRect(0, 0, ow, oh);
    uctx.imageSmoothingEnabled = true; uctx.imageSmoothingQuality = 'high';
    uctx.drawImage(full, 0, 0, ow, oh);
    if(mode === 'Sharp') sharpenCanvas(up, 1);
    const ms = fr.delay ? Math.max(20, fr.delay * 10) : 100;
    enc.addFrame(up, {copy: true, delay: ms});
    if(fr.disposalType === 2) fctx.clearRect(d.left, d.top, d.width, d.height);
    if(fr.disposalType === 3){ fctx.clearRect(0, 0, W, H); fctx.drawImage(snap, 0, 0); }
    onProgress && onProgress((i + 1) / frames.length * 50);
  }
  const blob = await new Promise((res, rej)=>{
    enc.on('finished', b => res(b));
    enc.on('abort', () => rej(new Error('GIF encoding was aborted.')));
    enc.on('progress', p => { onProgress && onProgress(50 + p * 50); });
    enc.render();
  });
  return {blob, msg: 'Upscaled ' + frames.length + ' frame(s) ' + scale + 'x to ' + ow + 'x' + oh + 'px (' + mode + '). Animation and frame delays kept; transparent areas became white.'};
}
/* Trace a raster image to SVG with imagetracerjs (MIT). Best for logos and simple graphics. */
async function vectorizeImage(imgd, opts){
  await loadScript('/assets/vendor/imagetracer/imagetracer_v1.2.6.js');
  if(!window.ImageTracer) throw new Error('Vectorizer could not be loaded.');
  const colors = (opts && opts.colors) || 8;
  const detail = (opts && opts.detail) || 'Medium';
  const D = {High: {ltres: 0.5, qtres: 0.5, pathomit: 0}, Medium: {ltres: 1, qtres: 1, pathomit: 8}, Smooth: {ltres: 2, qtres: 2, pathomit: 16}}[detail] || {ltres: 1, qtres: 1, pathomit: 8};
  let svg = window.ImageTracer.imagedataToSVG(imgd, {numberofcolors: colors, ltres: D.ltres, qtres: D.qtres, pathomit: D.pathomit, scale: 1, roundcoords: 1});
  if(!svg || svg.indexOf('<svg') !== 0) throw new Error('Could not trace this image — try a simpler graphic with fewer colours.');
  if((opts && opts.background) === 'Transparent'){
    svg = svg.replace(/fill="rgb\(255,255,255\)"/g, 'fill="none"');
  }
  return svg;
}
window.PDFLover = { PL, esc, downloadBlob, bytesToBlob, baseName, readBuf, readText, loadPdfDoc, pdfjsDoc, extractPagesText, renderPageImage, zipDownload, makeDocx, makeXlsx, makePptx, officeText, makeEpub, epubText, textToPdfDoc, ocrPdf, headerFooterPdf, flattenPdf, editMetadataPdf, resizePdfPages, encodeWav, audioToWav, wavToMp3, unzipFiles, unrarFiles, hexToRgb, rgbToHex, rgbToHsl, hslToRgb, convertUnit, sharpenCanvas, upscaleImageAI, preloadAIUpscaler, aiScaleFor, upscalePdf, upscaleAudio, upscaleGif, vectorizeImage };
