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
async function renderPageImage(bytes, pageNum, format){
  const doc = await pdfjsDoc(bytes);
  const page = await doc.getPage(pageNum);
  const scale = 3, vp = page.getViewport({scale}); /* max quality: 216 DPI render */
  const canvas = document.createElement('canvas');
  canvas.width = vp.width; canvas.height = vp.height;
  await page.render({canvasContext: canvas.getContext('2d'), viewport: vp}).promise;
  await doc.destroy();
  return new Promise(res => canvas.toBlob(b => res(b), format==='jpg'?'image/jpeg':'image/png', 1.0)); /* JPEG at max quality 1.0; PNG is lossless */
}
function zipDownload(files, zipName){ // files: [{name, blob|bytes}]
  const zip = new JSZip();
  for(const f of files) zip.file(f.name, f.blob || f.bytes);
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
function makeEpub(pages, title){
  const zip = new JSZip();
  zip.file('mimetype','application/epub+zip',{compression:'STORE'});
  zip.file('META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const chapters = pages.map((t,i)=>'<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Page '+(i+1)+'</title></head><body><h1>Page '+(i+1)+'</h1><p>'+esc(t).replace(/\n/g,'</p><p>')+'</p></body></html>');
  chapters.forEach((c,i)=>zip.file('OEBPS/chapter'+(i+1)+'.xhtml', c));
  zip.file('OEBPS/content.opf','<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" unique-identifier="id" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>'+esc(title)+'</dc:title><dc:creator>PDFMINT</dc:creator><dc:language>en</dc:language><dc:identifier id="id">pdf-lover-'+Date.now()+'</dc:identifier></metadata><manifest>' + chapters.map((_,i)=>'<item id="ch'+(i+1)+'" href="chapter'+(i+1)+'.xhtml" media-type="application/xhtml+xml"/>').join('') + '</manifest><spine>' + chapters.map((_,i)=>'<itemref idref="ch'+(i+1)+'"/>').join('') + '</spine></package>');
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
async function textToPdfDoc(lines, title){
  const doc = await PL.PDFDocument.create();
  const font = await doc.embedFont(PL.StandardFonts.Helvetica);
  const bold = await doc.embedFont(PL.StandardFonts.HelveticaBold);
  if(title) { const p = doc.addPage([595,842]); p.drawText(title,{x:50,y:780,size:18,font:bold}); }
  let page = doc.addPage([595,842]); let y = 790;
  const wrap = (text, size, fnt, maxW) => {
    const words = String(text).split(/\s+/); let line='';
    const lines=[];
    for(const w of words){ const t = line?line+' '+w:w; if(fnt.widthOfTextAtSize(t,size)>maxW){lines.push(line);line=w;} else line=t; }
    if(line) lines.push(line); return lines;
  };
  for(const raw of lines){
    for(const ln of wrap(raw, 11, font, 495)){
      if(y < 50){ page = doc.addPage([595,842]); y = 790; }
      page.drawText(ln,{x:50,y,size:11,font}); y -= 16;
    }
    y -= 6;
  }
  return doc;
}
/* OCR (optional, lazy): loads Tesseract.js from CDN only when the user opens OCR. */
async function ocrPdf(bytes, onProgress){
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
    const r = await window.Tesseract.recognize(blob, 'eng');
    out.push('--- Page '+i+' ---\n' + (r.data.text||'').trim());
  }
  await doc.destroy();
  return out.join('\n\n');
}
window.PDFLover = { PL, esc, downloadBlob, bytesToBlob, baseName, readBuf, readText, loadPdfDoc, pdfjsDoc, extractPagesText, renderPageImage, zipDownload, makeDocx, makeXlsx, makePptx, officeText, makeEpub, epubText, textToPdfDoc, ocrPdf };
