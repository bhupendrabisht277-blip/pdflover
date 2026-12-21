/* PDFMINT app — UI + 65 tools. All conversions run in the browser. */
'use strict';
const L = window.PDFLover; // NB: converters.js already declares these names at top level — use the L. namespace here
const $ = s => document.querySelector(s);
const fmtSize = b => { if(b==null||isNaN(b)) return ''; if(b<1024) return b+' bytes'; if(b<1048576) return (b/1024).toFixed(b<10240?1:0)+' KB'; return (b/1048576).toFixed(2)+' MB'; };
const targetBytes = o => { const v = parseFloat(o.targetsize||''); if(!v||v<=0) return 0; return Math.round(v*((o.targetunit||'KB')==='MB'?1048576:1024)); };
const loadImageFile = file => new Promise((res,rej)=>{ const im=new Image(); im.onload=()=>res(im); im.onerror=()=>rej(new Error('Could not read image: '+file.name)); im.src=URL.createObjectURL(file); });
async function imagesToPdf(files,o){
  const target = targetBytes(o);
  const wantQ = (o.quality && o.quality!=='Original') ? parseInt(o.quality,10)/100 : 0;
  if(!target && !wantQ){
    const doc = await L.PL.PDFDocument.create();
    for(const file of files){ const b = await L.readBuf(file); let img; try{ img = await doc.embedJpg(b); }catch(e){ img = await doc.embedPng(b); } const p = doc.addPage([img.width,img.height]); p.drawImage(img,{x:0,y:0,width:img.width,height:img.height}); }
    return {bytes: await doc.save(), reached:true};
  }
  const imgs = [];
  for(const file of files) imgs.push(await loadImageFile(file));
  const build = async (q,scale) => {
    const doc = await L.PL.PDFDocument.create();
    for(const im of imgs){
      const w = Math.max(1,Math.round(im.naturalWidth*scale)), h = Math.max(1,Math.round(im.naturalHeight*scale));
      const cv = document.createElement('canvas'); cv.width=w; cv.height=h;
      const cx = cv.getContext('2d'); cx.fillStyle='#ffffff'; cx.fillRect(0,0,w,h); cx.drawImage(im,0,0,w,h);
      const blob = await new Promise(r=>cv.toBlob(b=>r(b),'image/jpeg',q));
      if(!blob) throw new Error('Could not create JPEG from image.');
      const em = await doc.embedJpg(await blob.arrayBuffer());
      const p = doc.addPage([em.width,em.height]); p.drawImage(em,{x:0,y:0,width:em.width,height:em.height});
    }
    return await doc.save();
  };
  let q = wantQ || 0.9, scale = 1, best = await build(q,scale);
  if(target){
    while(best.length > target && q > 0.1){ q = Math.max(0.1, +(q-0.1).toFixed(2)); const b = await build(q,scale); if(b.length<best.length) best=b; }
    while(best.length > target && scale > 0.3){ scale = Math.round((scale-0.1)*100)/100; const b = await build(q,scale); if(b.length<best.length) best=b; }
  }
  return {bytes:best, reached: !target || best.length<=target};
}

async function convertImage(files, mime, ext, quality){
  const out=[];
  let firstSize='';
  for(const file of files){
    const im = await loadImageFile(file);
    const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    const cx = cv.getContext('2d');
    if(mime==='image/jpeg'){ cx.fillStyle='#ffffff'; cx.fillRect(0,0,cv.width,cv.height); }
    cx.drawImage(im,0,0);
    const blob = await new Promise(r=>cv.toBlob(b=>r(b),mime,quality||1.0));
    if(!blob) throw new Error('Could not convert image: '+file.name);
    if(!firstSize) firstSize = cv.width+'x'+cv.height;
    out.push({name:L.baseName(file)+'.'+ext, blob});
  }
  if(out.length===1) return {blob:out[0].blob, filename:out[0].name, msg:'Converted 1 image to '+ext.toUpperCase()+' ('+firstSize+').'};
  const z = await L.zipDownload(out, 'converted-images.zip');
  return {blob:z.blob, filename:z.filename, msg:'Converted '+out.length+' images to '+ext.toUpperCase()+' (ZIP). First image: '+firstSize+'.'};
}
const DOC = '<path d="M6 2h8l4 4v16H6z" fill="none" stroke="COLOR" stroke-width="2"/><path d="M14 2v4h4" fill="none" stroke="COLOR" stroke-width="2"/>';
const svg = (inner, color) => `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner.replaceAll('COLOR', color)}</svg>`;
const I = {
  merge:'<path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3M12 2v20"/>',
  split:'<path d="M12 3v18M7 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h2M17 3h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2"/>',
  compress:'<path d="M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>',
  word:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13l2 6 2-6M9 13h6"/>',
  edit:'<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  sign:'<path d="M3 17c3-1 5-4 6-8M6 14l8 3M14 8l7 3-4 4"/>',
  lock:'<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  rotate:'<path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6"/>',
  code:'<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  search:'<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/>',
  eye:'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  crop:'<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>',
  form:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  spark:'<path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/>',
  globe:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z"/>',
  book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5z"/>',
  flow:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><path d="M10 6.5h6a2 2 0 0 1 2 2V14M14 17.5H8a2 2 0 0 1-2-2V10"/>',
  text:'<path d="M4 7V5h16v2M9 20h6M12 5v15"/>',
  file: DOC
};
const CAT = {all:'All', workflows:'Workflows', organize:'Organize PDF', optimize:'Optimize PDF', convert:'Convert PDF', edit:'Edit PDF', security:'PDF Security', intelligence:'PDF Intelligence', audio:'Audio', archive:'Archive', unit:'Unit', text:'Text', color:'Color', number:'Number', upscale:'Upscale'};
/* Microsoft Office-style tile logos for ALL tools (user order 2026-12-09 ~21:00 IST): coloured rounded-square tile with a white bold letter, layered two-tone shade like Word/Excel/PowerPoint icons — [main colour, darker shade, label]. */
const OFFICE = {
 'pdf-to-word':['#2B579A','#1F3F70','W'],'word-to-pdf':['#2B579A','#1F3F70','W'],
 'pdf-to-excel':['#217346','#174F31','X'],'excel-to-pdf':['#217346','#174F31','X'],
 'pdf-to-powerpoint':['#D24726','#9C3418','P'],'powerpoint-to-pdf':['#D24726','#9C3418','P'],
 'pdf-to-jpg':['#B45309','#7C3A06','JPG'],'jpg-to-pdf':['#B45309','#7C3A06','JPG'],
 'pdf-to-png':['#6D28D9','#4C1D95','PNG'],'png-to-pdf':['#6D28D9','#4C1D95','PNG'],
 'pdf-to-html':['#E34F26','#A82E12','HTML'],'html-to-pdf':['#E34F26','#A82E12','HTML'],
 'pdf-to-text':['#475569','#2F3D4E','TXT'],'text-to-pdf':['#475569','#2F3D4E','TXT'],
 'pdf-to-epub':['#BE185D','#8A1143','EPUB'],'epub-to-pdf':['#BE185D','#8A1143','EPUB'],
 'pdf-to-markdown':['#111827','#0B1220','MD'],
 'image-to-pdf':['#0E7490','#0A5568','IMG'],'extract-images':['#0E7490','#0A5568','IMG'],'image-resizer':['#0E7490','#0A5568','IMG'],
 'scan-to-pdf':['#0E7490','#0A5568','SCAN'],
 'merge':['#0078D4','#005A9E','M'],'split':['#038387','#025E5F','S'],'compress':['#7719AA','#5A1280','C'],
 'edit-pdf':['#E3008C','#A80068','E'],'sign':['#0F4C81','#0A3558','S'],'watermark':['#92400E','#6B2F0A','W'],
 'rotate':['#4D7C0F','#365A0A','R'],'unlock':['#A4262C','#7A1C20','U'],'protect':['#C43E1C','#8F2C13','P'],
 'organize':['#0078D4','#005A9E','O'],'pdf-to-pdfa':['#7C3AED','#5B21B6','A'],'repair':['#B45309','#7C3A06','R'],
 'page-numbers':['#475569','#2F3D4E','123'],'ocr-pdf':['#7719AA','#5A1280','OCR'],'compare':['#D97706','#9A5A05','C'],
 'redact':['#111827','#0B1220','R'],'crop':['#217346','#174F31','C'],'pdf-forms':['#038387','#025E5F','F'],
 'ai-summarizer':['#E3008C','#A80068','AI'],'translate':['#0078D4','#005A9E','T'],
 'create-workflow':['#4D7C0F','#365A0A','W'],'remove-pages':['#A4262C','#7A1C20','R'],'extract-pages':['#D24726','#9C3418','Ex'],
 'header-footer':['#0078D4','#005A9E','HF'],'flatten-pdf':['#7719AA','#5A1280','FL'],
 'edit-metadata':['#475569','#2F3D4E','M'],'resize-pdf-pages':['#D97706','#9A5A05','RS'],
 'jpg-to-png':['#6D28D9','#4C1D95','JPG'],'png-to-jpg':['#B45309','#7C3A06','PNG'],
 'webp-to-jpg':['#B45309','#7C3A06','WEBP'],'webp-to-png':['#6D28D9','#4C1D95','WEBP'],
 'jpg-to-webp':['#0E7490','#0A5568','JPG'],'png-to-webp':['#0E7490','#0A5568','PNG'],
 'mp3-to-wav':['#7C3AED','#5B21B6','MP3'],'wav-to-mp3':['#7C3AED','#5B21B6','WAV'],'audio-to-wav':['#7C3AED','#5B21B6','A'],
 'create-zip':['#92400E','#6B2F0A','Z'],'extract-zip':['#92400E','#6B2F0A','Z'],'extract-rar':['#92400E','#6B2F0A','R'],
 'unit-converter':['#0078D4','#005A9E','U'],
 'case-converter':['#E3008C','#A80068','T'],'base64-converter':['#E3008C','#A80068','64'],'url-converter':['#E3008C','#A80068','URL'],
 'color-converter':['#D97706','#9A5A05','C'],
 'number-converter':['#217346','#174F31','N'],
 'upscale-image':['#0E7490','#0A5568','UP'],'upscale-pdf':['#E5322D','#A31F16','UP'],'upscale-audio':['#7C3AED','#5B21B6','UP'],
 'upscale-gif':['#0E7490','#0A5568','GIF'],'image-to-svg':['#059669','#047857','SVG']
};
const officeIc = t => { const o = OFFICE[t.id]; if(!o) return null; const fs = o[2].length===1?26:o[2].length===2?18:o[2].length===3?15:12; return `<span class="ic office" style="background:linear-gradient(105deg,${o[0]} 0 60%,${o[1]} 60% 100%);font-size:${fs}px">${o[2]}</span>`; };
const TOOLS = [
{id:'merge',name:'Merge PDF',cat:'organize',color:'#218c45',icon:'merge',desc:'Combine PDFs in the order you want.',multi:true,run:async f=>{const out=await L.PL.PDFDocument.create();let pages=0;for(const file of f){const d=await L.loadPdfDoc(await L.readBuf(file));pages+=d.getPageCount();const ps=await out.copyPages(d,d.getPageIndices());ps.forEach(p=>out.addPage(p));}return{blob:new Blob([await out.save()],{type:'application/pdf'}),filename:'merged.pdf',msg:'Merged '+f.length+' PDFs ('+pages+' pages total).'};}},
{id:'split',name:'Split PDF',cat:'organize',color:'#1ca69f',icon:'split',desc:'Split a PDF into separate files — one file per page, or several pages per file.',opts:[{key:'perfile',label:'Pages per file',type:'number',def:'1',placeholder:'1'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const per=Math.max(1,parseInt(o.perfile||'1',10)||1);const n=d.getPageCount();const files=[];for(let i=0;i<n;i+=per){const out=await L.PL.PDFDocument.create();const idx=[];for(let j=i;j<Math.min(i+per,n);j++)idx.push(j);const ps=await out.copyPages(d,idx);ps.forEach(p=>out.addPage(p));files.push({name:'pages-'+(i+1)+'-'+Math.min(i+per,n)+'.pdf',bytes:await out.save()});}const r=await L.zipDownload(files,'split-pages.zip');return{blob:r.blob,filename:r.filename,msg:'Split '+n+' page(s) into '+files.length+' file(s) ('+per+' page(s) per file).'};}},
{id:'compress',name:'Compress PDF',cat:'optimize',color:'#15c1b3',icon:'compress',desc:'Re-save a PDF to reduce its size — set a target size in KB or MB.',note:'In-browser re-save: removes unused objects and strips metadata. Image-heavy PDFs may shrink only a little. Set a target size to try for a smaller file — if it cannot be reached, the smallest possible size is shown.',opts:[{key:'targetsize',label:'Target size (optional)',type:'number',def:'',placeholder:'e.g. 500'},{key:'targetunit',label:'Target size unit',type:'select',options:['KB','MB'],def:'KB'}],run:async (f,o)=>{const orig=await L.readBuf(f[0]);const origSize=orig.byteLength;const target=targetBytes(o);const strip=d=>{d.setTitle('');d.setAuthor('');d.setCreator('');d.setProducer('');d.setSubject('');d.setKeywords([]);};const d1=await L.loadPdfDoc(orig);strip(d1);const b1=await d1.save({useObjectStreams:true});const out=await L.PL.PDFDocument.create();const d2=await L.loadPdfDoc(orig);const ps=await out.copyPages(d2,d2.getPageIndices());ps.forEach(p=>out.addPage(p));const b2=await out.save({useObjectStreams:true});const best=b1.length<=b2.length?b1:b2;let msg='Re-saved. Original: '+fmtSize(origSize)+', new: '+fmtSize(best.length)+'.';if(target){if(best.length<=target)msg+=' Target '+fmtSize(target)+' reached.';else msg+=' Target '+fmtSize(target)+' could not be reached in the browser — smallest possible here is '+fmtSize(best.length)+'. Images inside the PDF cannot be recompressed here.';}return{blob:new Blob([best],{type:'application/pdf'}),filename:L.baseName(f[0])+'-compressed.pdf',msg};}},
{id:'pdf-to-word',name:'PDF to Word',cat:'convert',color:'#2dbead',icon:'word',desc:'Convert PDF text to a Word document.',note:'Text-based conversion: text is preserved, original layout and images are not.',run:async f=>{const pages=await L.extractPagesText(await L.readBuf(f[0]));const blob=await L.makeDocx(pages.flatMap(p=>p.split(/\n/)),'PDF to Word');return{blob,filename:L.baseName(f[0])+'.docx',msg:'Converted '+pages.length+' pages to .docx (text-based).'};}},
{id:'jpg-to-pdf',name:'JPG to PDF',cat:'convert',color:'#13ae73',icon:'image',desc:'Convert JPG images to a PDF — set JPEG quality or a target size.',multi:true,accept:'image/*',opts:[{key:'quality',label:'JPEG quality',type:'select',options:['Original','95','90','80','70','60','50'],def:'Original'},{key:'targetsize',label:'Target size (optional)',type:'number',def:'',placeholder:'e.g. 500'},{key:'targetunit',label:'Target size unit',type:'select',options:['KB','MB'],def:'KB'}],run:async (f,o)=>{const r=await imagesToPdf(f,o);const target=targetBytes(o);let msg='Converted '+f.length+' image(s) to PDF.';if(target){if(r.reached)msg+=' Target '+fmtSize(target)+' reached.';else msg+=' Target '+fmtSize(target)+' could not be reached — smallest possible here is '+fmtSize(r.bytes.length)+'.';}return{blob:new Blob([r.bytes],{type:'application/pdf'}),filename:'images-to-pdf.pdf',msg};}},
{id:'pdf-to-jpg',name:'PDF to JPG',cat:'convert',color:'#199469',icon:'image',desc:'Convert every PDF page to a JPG image.',opts:[{key:'scale',label:'Image quality (scale)',type:'select',options:['Best (216 DPI)','Medium (150 DPI)','Small (96 DPI)'],def:'Best (216 DPI)'}],run:async (f,o)=>{const bytes=await L.readBuf(f[0]);const doc=await L.pdfjsDoc(bytes);const sc=(o.scale||'').startsWith('Medium')?2.08:(o.scale||'').startsWith('Small')?1.33:3;const dpi=sc===3?'216 DPI':sc===2.08?'150 DPI':'96 DPI';const files=[];for(let i=1;i<=doc.numPages;i++){files.push({name:'page-'+i+'.jpg',blob:await L.renderPageImage(bytes,i,'jpg',sc)});}const n=doc.numPages;await doc.destroy();const r=await L.zipDownload(files,'pdf-to-jpg.zip');return{blob:r.blob,filename:r.filename,msg:'Converted '+n+' page(s) to JPG at '+dpi+' (JPEG quality 1.0).'};}},
{id:'word-to-pdf',name:'Word to PDF',cat:'convert',color:'#259d83',icon:'word',desc:'Convert a Word document to PDF.',opts:[{key:'fontsize',label:'Font size',type:'select',options:['11','12','14','16'],def:'11'}],run:async (f,o)=>{const t=await L.officeText(f[0]);const doc=await L.textToPdfDoc(t.split(/\n+/),'Word to PDF',parseInt(o.fontsize||'11',10));const n=doc.getPageCount();return{blob:new Blob([await doc.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'.pdf',msg:'Converted .docx text to PDF ('+n+' page(s), font size '+(o.fontsize||'11')+').'};}},
{id:'pdf-to-excel',name:'PDF to Excel',cat:'convert',color:'#119c83',icon:'list',desc:'Convert PDF text to a spreadsheet.',note:'Text-based conversion: one row per text line.',run:async f=>{const pages=await L.extractPagesText(await L.readBuf(f[0]));const rows=pages.flatMap((p,i)=>p.split(/\n/).filter(Boolean).map(l=>['Page '+(i+1),l]));const blob=await L.makeXlsx([['Page','Text'],...rows]);return{blob,filename:L.baseName(f[0])+'.xlsx',msg:'Converted '+rows.length+' row(s) to .xlsx (text-based).'};}},
{id:'image-to-pdf',name:'Image to PDF',cat:'convert',color:'#259d59',icon:'image',desc:'Convert any image (JPG/PNG) to a PDF — set JPEG quality or a target size.',multi:true,accept:'image/*',opts:[{key:'quality',label:'JPEG quality',type:'select',options:['Original','95','90','80','70','60','50'],def:'Original'},{key:'targetsize',label:'Target size (optional)',type:'number',def:'',placeholder:'e.g. 500'},{key:'targetunit',label:'Target size unit',type:'select',options:['KB','MB'],def:'KB'}],run:async (f,o)=>{const r=await imagesToPdf(f,o);const target=targetBytes(o);let msg='Converted '+f.length+' image(s) to PDF.';if(target){if(r.reached)msg+=' Target '+fmtSize(target)+' reached.';else msg+=' Target '+fmtSize(target)+' could not be reached — smallest possible here is '+fmtSize(r.bytes.length)+'.';}return{blob:new Blob([r.bytes],{type:'application/pdf'}),filename:'image-to-pdf.pdf',msg};}},
{id:'pdf-to-powerpoint',name:'PDF to PowerPoint',cat:'convert',color:'#25dabf',icon:'word',desc:'Convert each PDF page to a slide.',note:'Text-based conversion: one slide per page, text only.',run:async f=>{const pages=await L.extractPagesText(await L.readBuf(f[0]));const blob=await L.makePptx(pages);return{blob,filename:L.baseName(f[0])+'.pptx',msg:'Converted '+pages.length+' pages to .pptx (text-based).'};}},
{id:'pdf-to-png',name:'PDF to PNG',cat:'convert',color:'#119c52',icon:'image',desc:'Convert every PDF page to a PNG image.',opts:[{key:'scale',label:'Image quality (scale)',type:'select',options:['Best (216 DPI)','Medium (150 DPI)','Small (96 DPI)'],def:'Best (216 DPI)'}],run:async (f,o)=>{const bytes=await L.readBuf(f[0]);const doc=await L.pdfjsDoc(bytes);const sc=(o.scale||'').startsWith('Medium')?2.08:(o.scale||'').startsWith('Small')?1.33:3;const dpi=sc===3?'216 DPI':sc===2.08?'150 DPI':'96 DPI';const files=[];for(let i=1;i<=doc.numPages;i++){files.push({name:'page-'+i+'.png',blob:await L.renderPageImage(bytes,i,'png',sc)});}const n=doc.numPages;await doc.destroy();const r=await L.zipDownload(files,'pdf-to-png.zip');return{blob:r.blob,filename:r.filename,msg:'Converted '+n+' page(s) to PNG at '+dpi+'.'};}},
{id:'jpg-to-png',name:'JPG to PNG',cat:'convert',color:'#6d28d9',icon:'image',desc:'Convert JPG images to PNG — lossless, keeps full quality.',multi:true,accept:'image/*',run:async f=>{return convertImage(f,'image/png','png');}},
{id:'png-to-jpg',name:'PNG to JPG',cat:'convert',color:'#b45309',icon:'image',desc:'Convert PNG images to JPG — transparent areas become white.',multi:true,accept:'image/*',opts:[{key:'quality',label:'JPEG quality',type:'select',options:['100','90','80'],def:'100'}],run:async (f,o)=>{return convertImage(f,'image/jpeg','jpg',parseFloat(o.quality||'100')/100);}},
{id:'webp-to-jpg',name:'WebP to JPG',cat:'convert',color:'#b45309',icon:'image',desc:'Convert WebP images to JPG.',multi:true,accept:'image/*',opts:[{key:'quality',label:'JPEG quality',type:'select',options:['100','90','80'],def:'100'}],run:async (f,o)=>{return convertImage(f,'image/jpeg','jpg',parseFloat(o.quality||'100')/100);}},
{id:'webp-to-png',name:'WebP to PNG',cat:'convert',color:'#6d28d9',icon:'image',desc:'Convert WebP images to PNG — lossless.',multi:true,accept:'image/*',run:async f=>{return convertImage(f,'image/png','png');}},
{id:'jpg-to-webp',name:'JPG to WebP',cat:'convert',color:'#0e7490',icon:'image',desc:'Convert JPG images to WebP — smaller files, same quality.',multi:true,accept:'image/*',opts:[{key:'quality',label:'WebP quality',type:'select',options:['100','90','80'],def:'100'}],run:async (f,o)=>{return convertImage(f,'image/webp','webp',parseFloat(o.quality||'100')/100);}},
{id:'png-to-webp',name:'PNG to WebP',cat:'convert',color:'#0e7490',icon:'image',desc:'Convert PNG images to WebP — smaller files, same quality.',multi:true,accept:'image/*',opts:[{key:'quality',label:'WebP quality',type:'select',options:['100','90','80'],def:'100'}],run:async (f,o)=>{return convertImage(f,'image/webp','webp',parseFloat(o.quality||'100')/100);}},
{id:'edit-pdf',name:'Edit PDF',cat:'edit',color:'#30cf9c',icon:'edit',desc:'Add a line of text to the first page.',opts:[{key:'text',label:'Text to add',type:'text',def:'Edited with PDFMINT'},{key:'size',label:'Font size',type:'select',options:['12','16','20','24'],def:'16'},{key:'position',label:'Position',type:'select',options:['Top','Bottom'],def:'Top'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const p=d.getPages()[0];const font=await d.embedFont(L.PL.StandardFonts.HelveticaBold);const sz=parseInt(o.size||'16',10)||16;const y=(o.position||'Top')==='Bottom'?60:p.getHeight()-60;p.drawText(o.text||'Edited',{x:50,y,size:sz,font,color:L.PL.rgb(0.9,0.2,0.2)});return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-edited.pdf',msg:'Text added to page 1 ('+(o.position||'Top').toLowerCase()+', size '+sz+').'};}},
{id:'sign',name:'Sign PDF',cat:'edit',color:'#29ae76',icon:'sign',desc:'Add a typed signature to the last page.',note:'Typed-signature overlay. Not a certified digital signature.',opts:[{key:'text',label:'Your name (signature)',type:'text',def:'Bhupendra Bisht'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const pages=d.getPages();const p=pages[pages.length-1];const font=await d.embedFont(L.PL.StandardFonts.TimesRomanItalic);p.drawText(o.text||'Signed',{x:50,y:80,size:28,font,color:L.PL.rgb(0.1,0.2,0.7)});p.drawText('Signed with PDFMINT — '+new Date().toLocaleDateString(),{x:50,y:60,size:10,font});return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-signed.pdf',msg:'Signature added to the last page.'};}},
{id:'rotate',name:'Rotate PDF',cat:'organize',color:'#19e683',icon:'rotate',desc:'Rotate all pages by 90, 180 or 270 degrees.',opts:[{key:'angle',label:'Angle',type:'select',options:['90','180','270'],def:'90'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const a=parseInt(o.angle||'90',10);for(const p of d.getPages())p.setRotation(L.PL.degrees((p.getRotation().angle+a)%360));return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-rotated.pdf',msg:'Rotated '+a+'°.'};}},
{id:'protect',name:'Protect PDF',cat:'security',color:'#15c15d',icon:'lock',desc:'Re-save a PDF with metadata stripped. Does not add password protection.',note:'Honest limit: real password encryption is NOT possible in a web page. This tool does not add a password and does not claim to. It only re-saves the file with metadata stripped.',warn:true,run:async f=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));d.setTitle('');d.setAuthor('');return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-resaved.pdf',msg:'Re-saved with metadata stripped. This file is NOT password-protected.'};}},
{id:'unlock',name:'Unlock PDF',cat:'security',color:'#1ca65a',icon:'lock',desc:'Re-save a PDF and strip its metadata. Cannot open password-encrypted PDFs.',note:'Honest limit: a truly password-encrypted PDF cannot be unlocked in the browser. This tool only re-saves an unencrypted PDF and strips metadata.',run:async f=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));d.setTitle('');d.setAuthor('');d.setCreator('');d.setProducer('');return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-unlocked.pdf',msg:'Re-saved with metadata stripped. If the file was password-encrypted, it cannot be opened here.'};}},
{id:'watermark',name:'Watermark',cat:'edit',color:'#22c97e',icon:'text',desc:'Add a watermark to every page.',opts:[{key:'text',label:'Watermark text',type:'text',def:'PDFMINT'},{key:'size',label:'Watermark size',type:'select',options:['36','48','72'],def:'48'},{key:'opacity',label:'Opacity (%)',type:'select',options:['25','50','75'],def:'50'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const font=await d.embedFont(L.PL.StandardFonts.HelveticaBold);const sz=parseInt(o.size||'48',10)||48;const op=(parseInt(o.opacity||'50',10)||50)/100;for(const p of d.getPages()){p.drawText(o.text||'PDFMINT',{x:120,y:p.getHeight()/2,size:sz,font,color:L.PL.rgb(0.85,0.85,0.85),opacity:op,rotate:L.PL.degrees(45)});}return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-watermarked.pdf',msg:'Watermark added to '+d.getPageCount()+' page(s) (size '+sz+', opacity '+(o.opacity||'50')+'%).'};}},
{id:'png-to-pdf',name:'PNG to PDF',cat:'convert',color:'#25da80',icon:'image',desc:'Convert PNG images to a PDF — set JPEG quality or a target size.',multi:true,accept:'image/*',opts:[{key:'quality',label:'JPEG quality',type:'select',options:['Original','95','90','80','70','60','50'],def:'Original'},{key:'targetsize',label:'Target size (optional)',type:'number',def:'',placeholder:'e.g. 500'},{key:'targetunit',label:'Target size unit',type:'select',options:['KB','MB'],def:'KB'}],run:async (f,o)=>{const r=await imagesToPdf(f,o);const target=targetBytes(o);let msg='Converted '+f.length+' PNG(s) to PDF.';if(target){if(r.reached)msg+=' Target '+fmtSize(target)+' reached.';else msg+=' Target '+fmtSize(target)+' could not be reached — smallest possible here is '+fmtSize(r.bytes.length)+'.';}return{blob:new Blob([r.bytes],{type:'application/pdf'}),filename:'png-to-pdf.pdf',msg};}},
{id:'excel-to-pdf',name:'Excel to PDF',cat:'convert',color:'#17d39e',icon:'list',desc:'Convert a spreadsheet to PDF.',opts:[{key:'fontsize',label:'Font size',type:'select',options:['11','12','14','16'],def:'11'}],run:async (f,o)=>{const t=await L.officeText(f[0]);const doc=await L.textToPdfDoc(t.split(/\n+/),'Excel to PDF',parseInt(o.fontsize||'11',10));const n=doc.getPageCount();return{blob:new Blob([await doc.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'.pdf',msg:'Converted .xlsx text to PDF ('+n+' page(s), font size '+(o.fontsize||'11')+').'};}},
{id:'powerpoint-to-pdf',name:'PowerPoint to PDF',cat:'convert',color:'#1fb791',icon:'word',desc:'Convert a presentation to PDF.',opts:[{key:'fontsize',label:'Font size',type:'select',options:['11','12','14','16'],def:'11'}],run:async (f,o)=>{const t=await L.officeText(f[0]);const doc=await L.textToPdfDoc(t.split(/\n+/),'PowerPoint to PDF',parseInt(o.fontsize||'11',10));const n=doc.getPageCount();return{blob:new Blob([await doc.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'.pdf',msg:'Converted .pptx text to PDF ('+n+' page(s), font size '+(o.fontsize||'11')+').'};}},
{id:'pdf-to-text',name:'PDF to Text',cat:'convert',color:'#30cf65',icon:'text',desc:'Extract all text from a PDF.',run:async f=>{const pages=await L.extractPagesText(await L.readBuf(f[0]));const out=pages.map((p,i)=>'--- Page '+(i+1)+' ---\n'+p).join('\n\n');return{blob:new Blob([out],{type:'text/plain'}),filename:L.baseName(f[0])+'.txt',msg:'Extracted text from '+pages.length+' page(s).'};}},
{id:'html-to-pdf',name:'HTML to PDF',cat:'convert',color:'#218c55',icon:'code',desc:'Convert an HTML file to PDF (text).',opts:[{key:'fontsize',label:'Font size',type:'select',options:['11','12','14','16'],def:'11'}],run:async (f,o)=>{const html=await L.readText(f[0]);const doc=new DOMParser().parseFromString(html,'text/html');const text=doc.body?doc.body.innerText:html;const d=await L.textToPdfDoc(text.split(/\n+/),'HTML to PDF',parseInt(o.fontsize||'11',10));const n=d.getPageCount();return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'.pdf',msg:'Converted HTML text to PDF ('+n+' page(s), font size '+(o.fontsize||'11')+', styles not preserved).'};}},
{id:'pdf-to-html',name:'PDF to HTML',cat:'convert',color:'#17d35c',icon:'code',desc:'Convert PDF text to an HTML page.',run:async f=>{const pages=await L.extractPagesText(await L.readBuf(f[0]));const html='<!DOCTYPE html>\n<html><head><meta charset="utf-8"><title>'+L.baseName(f[0])+'</title></head><body>\n'+pages.map((p,i)=>'<h2>Page '+(i+1)+'</h2>\n<p>'+p.split(/\n/).map(l=>l.trim()).filter(Boolean).join('</p>\n<p>')+'</p>').join('\n')+'\n</body></html>';return{blob:new Blob([html],{type:'text/html'}),filename:L.baseName(f[0])+'.html',msg:'Converted '+pages.length+' pages to HTML.'};}},
{id:'header-footer',name:'Header & Footer',cat:'edit',color:'#0f4c81',icon:'text',desc:'Add a header and footer text to every PDF page.',opts:[{key:'header',label:'Header text (optional)',type:'text',def:'',placeholder:'e.g. Company name'},{key:'footer',label:'Footer text (optional)',type:'text',def:'',placeholder:'e.g. Page footer'},{key:'size',label:'Font size',type:'select',options:['10','12','14','16'],def:'12'},{key:'position',label:'Add to',type:'select',options:['Both','Header only','Footer only'],def:'Both'},{key:'pages',label:'Apply to pages',type:'select',options:['All pages','First page only','Last page only'],def:'All pages'}],run:async (f,o)=>{const r=await L.headerFooterPdf(await L.readBuf(f[0]),o);return{blob:new Blob([r.bytes],{type:'application/pdf'}),filename:L.baseName(f[0])+'-header-footer.pdf',msg:r.msg};}},
{id:'resize-pdf-pages',name:'Resize PDF Pages',cat:'organize',color:'#d97706',icon:'file',desc:'Scale every page to A4, Letter, Legal or A5 size.',opts:[{key:'size',label:'Page size',type:'select',options:['A4','Letter','Legal','A5'],def:'A4'}],run:async (f,o)=>{const r=await L.resizePdfPages(await L.readBuf(f[0]),o.size||'A4');return{blob:new Blob([r.bytes],{type:'application/pdf'}),filename:L.baseName(f[0])+'-'+(o.size||'A4').toLowerCase()+'.pdf',msg:r.msg};}},
{id:'organize',name:'Organize PDF',cat:'organize',color:'#2dbe64',icon:'list',desc:'Reorder pages — enter the new order.',opts:[{key:'order',label:'New page order (e.g. 3,1,2)',type:'text',def:'',placeholder:'3,1,2'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const order=(o.order||'').split(',').map(s=>parseInt(s.trim(),10)-1).filter(n=>!isNaN(n)&&n>=0&&n<d.getPageCount());if(!order.length)throw new Error('Enter a valid page order, e.g. 3,1,2');const out=await L.PL.PDFDocument.create();const ps=await out.copyPages(d,order);ps.forEach(p=>out.addPage(p));return{blob:new Blob([await out.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-organized.pdf',msg:'Pages reordered: '+order.map(n=>n+1).join(', ')};}},
{id:'extract-pages',name:'Extract Pages',cat:'organize',color:'#2dbe7a',icon:'file',desc:'Keep only the pages you choose.',opts:[{key:'pages',label:'Pages to keep (e.g. 1,3-4)',type:'text',def:'',placeholder:'1,3-4'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const set=new Set();(o.pages||'').split(',').forEach(part=>{const m=part.trim().match(/^(\d+)-(\d+)$/);if(m){for(let i=+m[1];i<=+m[2];i++)set.add(i-1);}else{const n=parseInt(part.trim(),10);if(!isNaN(n))set.add(n-1);}});const idx=[...set].filter(i=>i>=0&&i<d.getPageCount()).sort((a,b)=>a-b);if(!idx.length)throw new Error('Enter pages to keep, e.g. 1,3-4');const out=await L.PL.PDFDocument.create();const ps=await out.copyPages(d,idx);ps.forEach(p=>out.addPage(p));return{blob:new Blob([await out.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-extracted.pdf',msg:'Extracted '+idx.length+' page(s).'};}},
{id:'remove-pages',name:'Remove Pages',cat:'organize',color:'#15c177',icon:'split',desc:'Delete pages from a PDF.',opts:[{key:'pages',label:'Pages to remove (e.g. 2,4-5)',type:'text',def:'',placeholder:'2,4-5'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const set=new Set();(o.pages||'').split(',').forEach(part=>{const m=part.trim().match(/^(\d+)-(\d+)$/);if(m){for(let i=+m[1];i<=+m[2];i++)set.add(i-1);}else{const n=parseInt(part.trim(),10);if(!isNaN(n))set.add(n-1);}});if(!set.size)throw new Error('Enter pages to remove, e.g. 2,4-5');const idx=[...set].sort((a,b)=>b-a);idx.forEach(i=>{if(i>=0&&i<d.getPageCount())d.removePage(i);});return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-pages-removed.pdf',msg:'Removed '+idx.length+' page(s). '+d.getPageCount()+' page(s) left.'};}},
{id:'pdf-to-epub',name:'PDF to EPUB',cat:'convert',color:'#29ae9e',icon:'book',desc:'Convert a PDF to an EPUB ebook.',opts:[{key:'title',label:'Book title',type:'text',def:'',placeholder:'Book title (optional)'},{key:'author',label:'Author',type:'text',def:'',placeholder:'Author name (optional)'}],run:async (f,o)=>{const pages=await L.extractPagesText(await L.readBuf(f[0]));const title=(o.title||'').trim()||L.baseName(f[0]);const blob=await L.makeEpub(pages,title,(o.author||'').trim());return{blob,filename:L.baseName(f[0])+'.epub',msg:'Converted '+pages.length+' pages to EPUB (title: '+title+').'};}},
{id:'epub-to-pdf',name:'EPUB to PDF',cat:'convert',color:'#13aea2',icon:'book',desc:'Convert an EPUB ebook to PDF.',opts:[{key:'fontsize',label:'Font size',type:'select',options:['11','12','14','16'],def:'11'}],run:async (f,o)=>{const t=await L.epubText(f[0]);const doc=await L.textToPdfDoc(t.split(/\n+/),'EPUB to PDF',parseInt(o.fontsize||'11',10));const n=doc.getPageCount();return{blob:new Blob([await doc.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'.pdf',msg:'Converted EPUB text to PDF ('+n+' page(s), font size '+(o.fontsize||'11')+').'};}},
{id:'pdf-to-markdown',name:'PDF to Markdown',cat:'convert',color:'#218c65',icon:'text',desc:'Convert PDF text to Markdown.',run:async f=>{const pages=await L.extractPagesText(await L.readBuf(f[0]));const out=pages.map((p,i)=>'## Page '+(i+1)+'\n\n'+p.split(/\n/).map(l=>l.trim()).filter(Boolean).join('\n\n')).join('\n\n');return{blob:new Blob([out],{type:'text/markdown'}),filename:L.baseName(f[0])+'.md',msg:'Converted '+pages.length+' pages to Markdown.'};}},
{id:'text-to-pdf',name:'Text to PDF',cat:'convert',color:'#19948e',icon:'text',desc:'Convert a text file to PDF.',opts:[{key:'fontsize',label:'Font size',type:'select',options:['11','12','14','16'],def:'11'}],run:async (f,o)=>{const t=await f[0].text();const doc=await L.textToPdfDoc(t.split(/\n/),'Text to PDF',parseInt(o.fontsize||'11',10));const n=doc.getPageCount();return{blob:new Blob([await doc.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'.pdf',msg:'Converted text to PDF ('+n+' page(s), font size '+(o.fontsize||'11')+').'};}},
{id:'image-resizer',name:'Image Resizer',cat:'convert',color:'#22c9b0',icon:'image',desc:'Resize images by pixels or percent — presets, rotate, flip, format & target size.',multi:true,accept:'image/*',note:'Runs fully in your browser. JPG/PNG/WebP output. Target size is compulsory: enter it in KB or MB (either one). Quality, then dimensions, shrink until the file fits that size.',opts:[{key:'preset',label:'Preset size',type:'select',options:['Custom','Passport 35x45mm (413x531)','2x2 inch (600x600)','3x4 cm (354x472)','Instagram Post (1080x1080)','YouTube Thumbnail (1280x720)','Facebook Profile (170x170)','WhatsApp DP (640x640)'],def:'Custom'},{key:'mode',label:'Resize by',type:'select',options:['Pixels','Percent'],def:'Pixels'},{key:'width',label:'Width (px)',type:'number',def:'',placeholder:'e.g. 800'},{key:'height',label:'Height (px)',type:'number',def:'',placeholder:'e.g. 600'},{key:'percent',label:'Percent (%)',type:'number',def:'50',placeholder:'e.g. 50'},{key:'aspect',label:'Maintain aspect ratio',type:'select',options:['Yes','No'],def:'Yes'},{key:'format',label:'Output format',type:'select',options:['JPEG','PNG','WEBP'],def:'JPEG'},{key:'quality',label:'Quality (%)',type:'select',options:['100','95','90','80','70','60','50'],def:'100'},{key:'rotate',label:'Rotate',type:'select',options:['0','90','180','270'],def:'0'},{key:'flip',label:'Flip',type:'select',options:['None','Horizontal','Vertical'],def:'None'},{key:'background',label:'Background (for JPG)',type:'select',options:['White','Black','Red','Blue','Transparent'],def:'White'},{key:'targetkb',label:'Target size in KB * (compulsory)',type:'number',def:'',placeholder:'e.g. 50'},{key:'targetmb',label:'Target size in MB * (compulsory)',type:'number',def:'',placeholder:'e.g. 2'}],run:async (f,o)=>{if(f.length>10)throw new Error('Ek baar me zyada se zyada 10 images resize ho sakti hain.');const loadImg=file=>new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>rej(new Error('Could not read image: '+file.name));im.src=URL.createObjectURL(file);});const PRESETS={'Passport 35x45mm (413x531)':[413,531],'2x2 inch (600x600)':[600,600],'3x4 cm (354x472)':[354,472],'Instagram Post (1080x1080)':[1080,1080],'YouTube Thumbnail (1280x720)':[1280,720],'Facebook Profile (170x170)':[170,170],'WhatsApp DP (640x640)':[640,640]};const out=[];const dims=[];for(const file of f){const img=await loadImg(file);let iw=img.naturalWidth,ih=img.naturalHeight;const rot=parseInt(o.rotate||'0',10);if(rot===90||rot===270){const t=iw;iw=ih;ih=t;}let tw,th;const preset=o.preset||'Custom';if(preset!=='Custom'&&PRESETS[preset]){[tw,th]=PRESETS[preset];}else if((o.mode||'Pixels')==='Percent'){const p=Math.max(1,parseFloat(o.percent||'50'))/100;tw=Math.max(1,Math.round(iw*p));th=Math.max(1,Math.round(ih*p));}else{const unitF=o.unit==='Centimeter'?118.11:o.unit==='Inch'?300:1;const w=Math.round(parseFloat(o.width||'')*unitF)||0,h=Math.round(parseFloat(o.height||'')*unitF)||0;const keep=(o.aspect||'Yes')==='Yes';if(w&&h){tw=w;th=keep?Math.round(w*ih/iw):h;}else if(w){tw=w;th=Math.round(w*ih/iw);}else if(h){th=h;tw=Math.round(h*iw/ih);}else{tw=iw;th=ih;}}const canvas=document.createElement('canvas');canvas.width=tw;canvas.height=th;const ctx=canvas.getContext('2d');const fmt=(o.format||'JPEG').toLowerCase();const bg=o.background||'White';const BGC={White:'#ffffff',Black:'#000000',Red:'#ff0000',Blue:'#0000ff'};if(fmt==='jpeg'||bg!=='Transparent'){ctx.fillStyle=BGC[bg]||'#ffffff';ctx.fillRect(0,0,tw,th);}ctx.save();ctx.translate(tw/2,th/2);ctx.rotate(rot*Math.PI/180);const flip=o.flip||'None';ctx.scale(flip==='Horizontal'?-1:1,flip==='Vertical'?-1:1);const dw=(rot===90||rot===270)?th:tw,dh=(rot===90||rot===270)?tw:th;ctx.drawImage(img,-dw/2,-dh/2,dw,dh);ctx.restore();const mime=fmt==='png'?'image/png':fmt==='webp'?'image/webp':'image/jpeg';let q=parseInt(o.quality||'100',10)/100;const shot=(cv,qq)=>new Promise(r=>cv.toBlob(b=>r(b),mime,qq));let blob=await shot(canvas,q);const targetKB=parseInt(o.targetmb||'',10)?parseInt(o.targetmb,10)*1024:parseInt(o.targetkb||'',10);if(targetKB&&blob&&blob.size>targetKB*1024&&fmt!=='png'){while(q>0.1&&blob.size>targetKB*1024){q=Math.max(0.1,q-0.1);blob=await shot(canvas,q);}let sc=0.9;while(blob.size>targetKB*1024&&sc>0.3){const c2=document.createElement('canvas');c2.width=Math.max(1,Math.round(tw*sc));c2.height=Math.max(1,Math.round(th*sc));c2.getContext('2d').drawImage(canvas,0,0,c2.width,c2.height);blob=await shot(c2,q);sc-=0.1;}}if(!blob)throw new Error('Could not create the resized image.');const ext=fmt==='png'?'png':fmt==='webp'?'webp':'jpg';dims.push(tw+'x'+th);out.push({name:L.baseName(file)+'-resized.'+ext,blob});}if(out.length===1)return{blob:out[0].blob,filename:out[0].name,msg:'Resized 1 image to '+dims[0]+'px.'};return L.zipDownload(out.map(x=>({name:x.name,blob:x.blob})),'resized-images.zip');}},
{id:'scan-to-pdf',name:'Scan to PDF',cat:'convert',color:'#1fb7a8',icon:'image',desc:'Convert scanned images to a PDF.',multi:true,accept:'image/*',run:async f=>{const doc=await L.PL.PDFDocument.create();for(const file of f){const b=await L.readBuf(file);let img;try{img=await doc.embedJpg(b);}catch(e){img=await doc.embedPng(b);}const p=doc.addPage([img.width,img.height]);p.drawImage(img,{x:0,y:0,width:img.width,height:img.height});}return{blob:new Blob([await doc.save()],{type:'application/pdf'}),filename:'scanned.pdf',msg:'Converted '+f.length+' scanned image(s) to PDF.'};}},
{id:'upscale-image',name:'Upscale Image',cat:'upscale',color:'#0e7490',icon:'image',desc:'Enlarge an image to 2x, 3x, 4x or 2K, 4K, 8K, 10K resolution — Smooth, Balanced, Sharp or real AI (ESRGAN).',multi:true,accept:'image/*',note:'Honest limit: Smooth/Balanced/Sharp are browser-based upscaling, NOT AI. Your image is enlarged cleanly with smoothing or sharpening, but no new detail can be invented — a blurry photo stays blurry. Accepts any image your browser can open: JPG, PNG, WebP, BMP and AVIF. 2K/4K/8K/10K set the longest side to 2048/3840/7680/10240 px — 8K and 10K are very large and need a powerful device; they may fail on phones. AI (ESRGAN, beta) runs a real ESRGAN neural network in your browser — visibly sharper than canvas smoothing. It now picks the matching model size (2x/3x/4x) and starts loading as soon as you pick AI, so it is much faster than before, but can still take seconds per photo and needs a good device. AI mode auto-starts: upload a photo (or switch to AI with a photo loaded) and the upscale begins by itself — Convert is only needed to re-run. AI input must be 1500 px or smaller on the longest side; bigger photos use the fast modes. If the AI model fails to load, you get a clear error — never a canvas result labelled as AI.',opts:[{key:'scale',label:'Upscale',type:'select',options:['2x','3x','4x','2K (2048px)','4K (3840px)','8K (7680px)','10K (10240px)'],def:'2x'},{key:'mode',label:'Quality mode',type:'select',options:['Smooth','Balanced','Sharp','AI (ESRGAN, beta)'],def:'Balanced'},{key:'format',label:'Output format',type:'select',options:['PNG','JPG','WebP'],def:'PNG'},{key:'quality',label:'JPG/WebP quality (%)',type:'select',options:['100','95','90','80'],def:'100'}],run:async (f,o,prog)=>{const sel=o.scale||'2x';const KT={2:2048,4:3840,8:7680,10:10240};const kM=/^(\d+)K/.exec(sel);const target=kM?KT[parseInt(kM[1],10)]||null:null;const sc=target?null:(parseInt(sel.replace('x',''),10)||2);const label=target?sel.split(' ')[0]:sc+'x';const mode=o.mode||'Balanced';const isAI=mode==='AI (ESRGAN, beta)';const fmt=(o.format||'PNG').toLowerCase();const q=parseFloat(o.quality||'100')/100;const mime=fmt==='jpg'?'image/jpeg':fmt==='webp'?'image/webp':'image/png';const out=[];const dims=[];for(let idx=0;idx<f.length;idx++){const file=f[idx];const im=await loadImageFile(file);const iw=im.naturalWidth,ih=im.naturalHeight;if(isAI&&Math.max(iw,ih)>1500)throw new Error('AI mode ke liye photo 1500 px se chhoti honi chahiye (longest side) — badi photo ke liye Smooth/Balanced/Sharp use karo.');let w,h;if(target){const s=target/Math.max(iw,ih);w=Math.max(1,Math.round(iw*s));h=Math.max(1,Math.round(ih*s));}else{w=iw*sc;h=ih*sc;}if(w>10240||h>10240)throw new Error(target?'This photo is too large to make '+label+' in the browser — try a smaller target.':(sc>2?'Upscaled image would be larger than 10240 px on a side — try 2x instead.':'This photo is already very large — even 2x would pass 10240 px on a side, which the browser cannot handle. It is already HD size.'));const cv=document.createElement('canvas');cv.width=w;cv.height=h;const cx=cv.getContext('2d');if(fmt==='jpg'){cx.fillStyle='#ffffff';cx.fillRect(0,0,w,h);}cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';if(isAI){const needed=Math.max(w,h)/Math.max(iw,ih);const ai=await L.upscaleImageAI(im,(r)=>{if(prog)prog(Math.round(((idx+r)/f.length)*100));},needed);cx.drawImage(ai,0,0,w,h);}else{cx.drawImage(im,0,0,w,h);if(mode==='Sharp')L.sharpenCanvas(cv,1);else if(mode==='Balanced')L.sharpenCanvas(cv,0.5);}const blob=await new Promise(r=>cv.toBlob(b=>r(b),mime,fmt==='png'?undefined:q));if(!blob)throw new Error('Could not upscale image: '+file.name);dims.push(w+'x'+h);out.push({name:L.baseName(file)+'-upscaled-'+label.toLowerCase()+'.'+(fmt==='jpg'?'jpg':fmt),blob});}if(out.length===1)return{blob:out[0].blob,filename:out[0].name,msg:'Upscaled 1 image to '+dims[0]+'px ('+label+', '+mode+', '+fmt.toUpperCase()+').'};const z=await L.zipDownload(out,'upscaled-images.zip');return{blob:z.blob,filename:z.filename,msg:'Upscaled '+out.length+' images to '+label+' ('+mode+', '+fmt.toUpperCase()+'). First: '+dims[0]+'px.'};}},
{id:'upscale-pdf',name:'Upscale PDF',cat:'upscale',color:'#e5322d',icon:'file',desc:'Re-render every PDF page at higher DPI for sharper printing.',note:'Honest limit: each page is re-rendered as an image, so text is no longer selectable and the file gets bigger. Best for printing, not for editing. 600 DPI is slow and heavy on large PDFs.',opts:[{key:'dpi',label:'Output DPI',type:'select',options:['150','300','600'],def:'300'},{key:'quality',label:'JPEG quality (%)',type:'select',options:['100','95','90','80'],def:'100'}],run:async (f,o,prog)=>{const dpi=parseInt(o.dpi||'300',10);const q=parseFloat(o.quality||'100')/100;const r=await L.upscalePdf(await L.readBuf(f[0]),dpi,q,(i,n)=>prog(i/n*100));return{blob:new Blob([r.bytes],{type:'application/pdf'}),filename:L.baseName(f[0])+'-upscaled-'+dpi+'dpi.pdf',msg:r.msg};}},
{id:'upscale-audio',name:'Upscale Audio',cat:'upscale',color:'#7c3aed',icon:'file',desc:'Resample audio to a higher sample rate — 48, 96 or 192 kHz.',accept:'audio/*',note:'Honest limit: upsampling raises the sample rate, but it adds no new detail — the sound stays the same, only the file format is higher-resolution. Accepts any audio your browser can decode: MP3, WAV, OGG, M4A and FLAC.',opts:[{key:'samplerate',label:'Target sample rate',type:'select',options:['48000','96000','192000'],def:'48000'},{key:'bitdepth',label:'Bit depth',type:'select',options:['16-bit','24-bit'],def:'16-bit'}],run:async (f,o)=>{const sr=parseInt(o.samplerate||'48000',10);const bits=(o.bitdepth||'16-bit').startsWith('24')?24:16;const r=await L.upscaleAudio(await L.readBuf(f[0]),{sampleRate:sr,bits});return{blob:new Blob([r.bytes],{type:'audio/wav'}),filename:L.baseName(f[0])+'-upscaled-'+Math.round(sr/1000)+'k.wav',msg:r.msg};}},
{id:'upscale-gif',name:'Upscale GIF',cat:'upscale',color:'#0e7490',icon:'image',desc:'Upscale an animated GIF 2x or 3x — animation and frame delays kept.',accept:'.gif,image/gif',note:'Honest limit: each frame is upscaled in your browser (NOT AI) — no new detail is invented. Big GIFs take time and the file gets bigger. Transparent areas become white in the output.',opts:[{key:'scale',label:'Upscale',type:'select',options:['2x','3x'],def:'2x'},{key:'mode',label:'Quality mode',type:'select',options:['Smooth','Sharp'],def:'Smooth'}],run:async (f,o,prog)=>{const scale=parseInt((o.scale||'2x').replace('x',''),10)||2;const r=await L.upscaleGif(await L.readBuf(f[0]),{scale,mode:o.mode||'Smooth'},prog);return{blob:r.blob,filename:L.baseName(f[0])+'-upscaled-'+scale+'x.gif',msg:r.msg};}},
{id:'image-to-svg',name:'Image to SVG (Vectorize)',cat:'upscale',color:'#059669',icon:'image',desc:'Turn a logo or graphic into an SVG vector — scales forever, quality never drops.',accept:'image/*',note:'Honest limit: best for logos and simple graphics with few colours. Photos become posterised and artistic, not photorealistic. Choose Transparent to make a white background transparent.',opts:[{key:'colors',label:'Number of colours',type:'select',options:['2','4','8','16'],def:'8'},{key:'detail',label:'Detail',type:'select',options:['High','Medium','Smooth'],def:'Medium'},{key:'background',label:'Background',type:'select',options:['Transparent','White'],def:'Transparent'}],run:async (f,o)=>{const im=await loadImageFile(f[0]);const maxDim=1200;const sc=Math.min(1,maxDim/Math.max(im.naturalWidth,im.naturalHeight));const w=Math.max(1,Math.round(im.naturalWidth*sc)),h=Math.max(1,Math.round(im.naturalHeight*sc));const cv=document.createElement('canvas');cv.width=w;cv.height=h;const cx=cv.getContext('2d');cx.fillStyle='#ffffff';cx.fillRect(0,0,w,h);cx.drawImage(im,0,0,w,h);const imgd=cx.getImageData(0,0,w,h);const svg=await L.vectorizeImage(imgd,{colors:parseInt(o.colors||'8',10),detail:o.detail||'Medium',background:o.background||'Transparent'});return{blob:new Blob([svg],{type:'image/svg+xml'}),filename:L.baseName(f[0])+'.svg',msg:'Vectorized to SVG ('+(o.colors||'8')+' colours, '+(o.detail||'Medium')+' detail, '+(o.background||'Transparent').toLowerCase()+' background). Scales to any size without losing quality.'};}},
{id:'mp3-to-wav',name:'MP3 to WAV',cat:'audio',color:'#7c3aed',icon:'file',desc:'Convert MP3 audio to WAV — decoded in your browser.',accept:'audio/*',opts:[{key:'sampleRate',label:'Sample rate',type:'select',options:['Original','8000','16000','22050','44100','48000'],def:'Original'},{key:'channels',label:'Channels',type:'select',options:['Original','Mono','Stereo'],def:'Original'}],run:async (f,o)=>{const sr=(o.sampleRate||'Original')==='Original'?0:parseInt(o.sampleRate,10);const ch=(o.channels||'Original')==='Original'?0:(o.channels==='Mono'?1:2);const r=await L.audioToWav(await L.readBuf(f[0]),{sampleRate:sr,channels:ch});return{blob:new Blob([r.bytes],{type:'audio/wav'}),filename:L.baseName(f[0])+'.wav',msg:r.msg};}},
{id:'audio-to-wav',name:'Audio to WAV',cat:'audio',color:'#7c3aed',icon:'file',desc:'Convert any supported audio file to WAV.',accept:'audio/*',opts:[{key:'sampleRate',label:'Sample rate',type:'select',options:['Original','8000','16000','22050','44100','48000'],def:'Original'},{key:'channels',label:'Channels',type:'select',options:['Original','Mono','Stereo'],def:'Original'}],run:async (f,o)=>{const sr=(o.sampleRate||'Original')==='Original'?0:parseInt(o.sampleRate,10);const ch=(o.channels||'Original')==='Original'?0:(o.channels==='Mono'?1:2);const r=await L.audioToWav(await L.readBuf(f[0]),{sampleRate:sr,channels:ch});return{blob:new Blob([r.bytes],{type:'audio/wav'}),filename:L.baseName(f[0])+'.wav',msg:r.msg};}},
{id:'wav-to-mp3',name:'WAV to MP3',cat:'audio',color:'#7c3aed',icon:'file',desc:'Convert WAV audio to MP3 — pick the bitrate.',note:'MP3 encoding loads the lamejs encoder from the internet on first use (like OCR). Your audio is still processed in your browser.',accept:'audio/*',opts:[{key:'bitrate',label:'MP3 bitrate',type:'select',options:['64','96','128','192','256','320'],def:'128'}],run:async (f,o)=>{const r=await L.wavToMp3(await L.readBuf(f[0]),parseInt(o.bitrate||'128',10));return{blob:new Blob([r.bytes],{type:'audio/mpeg'}),filename:L.baseName(f[0])+'.mp3',msg:r.msg};}},
{id:'ocr-pdf',name:'OCR PDF',cat:'intelligence',color:'#17d3ba',icon:'search',desc:'Extract text from scanned pages.',note:'OCR loads Tesseract.js from the internet on first use (the only tool that needs a connection). Scanned-image text only; accuracy varies.',opts:[{key:'language',label:'OCR language',type:'select',options:['English','Hindi','English + Hindi'],def:'English'}],run:async (f,o,prog)=>{const bytes=await L.readBuf(f[0]);const lang=(o.language||'English')==='Hindi'?'hin':(o.language||'')==='English + Hindi'?'eng+hin':'eng';const text=await L.ocrPdf(bytes,(i,n)=>prog(i/n*100),lang);return{blob:new Blob([text],{type:'text/plain'}),filename:L.baseName(f[0])+'-ocr.txt',msg:'OCR finished ('+(o.language||'English')+') — '+text.length+' characters extracted. Text downloaded as .txt.'};}},
{id:'ai-summarizer',name:'AI Summarizer',cat:'intelligence',color:'#22c997',icon:'spark',desc:'Extractive summary of a PDF.',note:'Honest limit: this is an extractive summary (first sentences of each page) made in your browser. No AI model runs here and no text is sent anywhere.',opts:[{key:'length',label:'Summary length',type:'select',options:['Short (1 sentence per page)','Medium (2 sentences per page)','Long (3 sentences per page)'],def:'Medium (2 sentences per page)'}],run:async (f,o)=>{const pages=await L.extractPagesText(await L.readBuf(f[0]));const per=(o.length||'').startsWith('Short')?1:(o.length||'').startsWith('Long')?3:2;const lines=[];pages.forEach((p,i)=>{const s=p.split(/(?<=[.!?])\s+/).filter(Boolean).slice(0,per);lines.push('Page '+(i+1)+': '+s.join(' '));});const words=pages.join(' ').split(/\s+/).filter(Boolean).length;const out='PDFMINT — Extractive Summary\nWords: '+words+'\nPages: '+pages.length+'\n\n'+lines.join('\n\n');return{blob:new Blob([out],{type:'text/plain'}),filename:L.baseName(f[0])+'-summary.txt',msg:'Summary ready ('+words+' words, '+pages.length+' pages, '+(o.length||'Medium (2 sentences per page)').split(' ')[0].toLowerCase()+' length).'};}},
{id:'translate',name:'Translate PDF',cat:'intelligence',color:'#19e6a2',icon:'globe',desc:'Extract the full text of a PDF so you can translate it elsewhere.',note:'Honest limit: translation itself is not done in the browser. This tool extracts the full text so you can paste it into a translator.',run:async f=>{const pages=await L.extractPagesText(await L.readBuf(f[0]));const out=pages.map((p,i)=>'--- Page '+(i+1)+' ---\n'+p).join('\n\n');return{blob:new Blob([out],{type:'text/plain'}),filename:L.baseName(f[0])+'-text.txt',msg:'Text extracted ('+pages.length+' pages). Paste it into your translator of choice.'};}},
{id:'compare',name:'Compare PDF',cat:'intelligence',color:'#30cfb4',icon:'eye',desc:'Compare two PDFs page by page (text).',multi:true,note:'Text comparison only — layout and images are not compared.',run:async f=>{if(f.length<2)throw new Error('Upload two PDF files.');const a=await L.extractPagesText(await L.readBuf(f[0]));const b=await L.extractPagesText(await L.readBuf(f[1]));let out='PDFMINT — Compare\nFile A: '+f[0].name+' ('+a.length+' pages)\nFile B: '+f[1].name+' ('+b.length+' pages)\n\n';const n=Math.max(a.length,b.length);for(let i=0;i<n;i++){out+='Page '+(i+1)+': '+(a[i]===b[i]?'SAME':'DIFFERENT')+'\n';}return{blob:new Blob([out],{type:'text/plain'}),filename:'compare-report.txt',msg:'Compared '+a.length+' vs '+b.length+' pages. Report downloaded.'};}},
{id:'pdf-forms',name:'PDF Forms',cat:'edit',color:'#29ae8a',icon:'form',desc:'List and fill text fields in a form.',opts:[{key:'text',label:'Value to fill into text fields',type:'text',def:'',placeholder:'value (optional)'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const form=d.getForm();const fields=form.getFields();const names=fields.map(x=>x.getName());let filled=0;if(o.text){for(const fld of fields){if(fld.constructor.name==='PDFTextField'){fld.setText(o.text);filled++;}}form.updateFieldAppearances();}return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-form.pdf',msg:fields.length?('Form fields ('+fields.length+'): '+names.join(', ')+(filled?'. Filled '+filled+' text field(s).':'')):'This PDF has no form fields.'};}},
{id:'page-numbers',name:'Page Numbers',cat:'edit',color:'#259d95',icon:'list',desc:'Add page numbers to every page.',opts:[{key:'position',label:'Position',type:'select',options:['Bottom centre','Bottom right','Top centre'],def:'Bottom centre'},{key:'format',label:'Number format',type:'select',options:['Page N of M','N only'],def:'Page N of M'}],run:async (f,o)=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));const font=await d.embedFont(L.PL.StandardFonts.Helvetica);const n=d.getPageCount();d.getPages().forEach((p,i)=>{const txt=(o.format||'Page N of M')==='N only'?String(i+1):'Page '+(i+1)+' of '+n;const w=font.widthOfTextAtSize(txt,10);const pos=o.position||'Bottom centre';const x=pos==='Bottom right'?p.getWidth()-w-30:(p.getWidth()-w)/2;const y=pos==='Top centre'?p.getHeight()-30:20;p.drawText(txt,{x,y,size:10,font,color:L.PL.rgb(0.4,0.4,0.4)});});return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-numbered.pdf',msg:'Page numbers added to '+n+' page(s) ('+(o.position||'Bottom centre').toLowerCase()+', '+(o.format||'Page N of M')+').'};}},
{id:'crop',name:'Crop PDF',cat:'edit',color:'#13ae8a',icon:'crop',desc:'Crop every page by a margin.',opts:[{key:'margin',label:'Margin to crop (points)',type:'number',def:'36'}],run:async (f,o)=>{const m=parseInt(o.margin||'36',10);const d=await L.loadPdfDoc(await L.readBuf(f[0]));for(const p of d.getPages()){const w=p.getWidth(),h=p.getHeight();p.setCropBox(m,m,Math.max(10,w-2*m),Math.max(10,h-2*m));}return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-cropped.pdf',msg:'Cropped by '+m+' points on each side.'};}},
{id:'redact',name:'Redact PDF',cat:'edit',color:'#19947c',icon:'eye',desc:'Black out a word or phrase on every page.',opts:[{key:'text',label:'Text to redact',type:'text',def:'',placeholder:'word to black out'}],run:async (f,o)=>{if(!o.text)throw new Error('Enter the text to redact.');const bytes=await L.readBuf(f[0]);const d=await L.loadPdfDoc(bytes);const doc=await L.pdfjsDoc(bytes);for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);const tc=await page.getTextContent();const vp=page.getViewport({scale:1});const p=d.getPages()[i-1];for(const it of tc.items){if(it.str && it.str.toLowerCase().includes(o.text.toLowerCase())){const t=it.transform;const x=t[4];const y=vp.height-t[5]-it.height;p.drawRectangle({x,y,width:it.width,height:it.height+2,color:L.PL.rgb(0,0,0)});}}}await doc.destroy();return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-redacted.pdf',msg:'Redaction applied where the text was found (text layer).'};}},
{id:'repair',name:'Repair PDF',cat:'optimize',color:'#119c97',icon:'file',desc:'Try to repair a damaged PDF by re-saving it.',note:'Best-effort repair: the file is re-parsed and re-saved. Badly damaged files may still fail.',run:async f=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));return{blob:new Blob([await d.save()],{type:'application/pdf'}),filename:L.baseName(f[0])+'-repaired.pdf',msg:'Re-parsed and re-saved ('+d.getPageCount()+' page(s)).'};}},
{id:'pdf-to-pdfa',name:'PDF to PDF/A',cat:'optimize',color:'#25da64',icon:'file',desc:'Re-save a PDF in an archive-friendly form.',note:'Re-save only — this is not a certified PDF/A conversion.',run:async f=>{const d=await L.loadPdfDoc(await L.readBuf(f[0]));return{blob:new Blob([await d.save({useObjectStreams:false})],{type:'application/pdf'}),filename:L.baseName(f[0])+'-pdfa.pdf',msg:'Re-saved ('+d.getPageCount()+' page(s)).'};}},
{id:'flatten-pdf',name:'Flatten PDF',cat:'optimize',color:'#7719aa',icon:'file',desc:'Flatten form fields into the page — filled values become permanent.',note:'Flattened fields can no longer be edited. Keep a copy of the original if you need to change the form later.',run:async f=>{const r=await L.flattenPdf(await L.readBuf(f[0]));return{blob:new Blob([r.bytes],{type:'application/pdf'}),filename:L.baseName(f[0])+'-flattened.pdf',msg:r.msg};}},
{id:'edit-metadata',name:'Edit Metadata',cat:'edit',color:'#475569',icon:'form',desc:'Edit a PDF title, author, subject and keywords.',opts:[{key:'title',label:'Title',type:'text',def:'',placeholder:'Document title'},{key:'author',label:'Author',type:'text',def:'',placeholder:'Author name'},{key:'subject',label:'Subject',type:'text',def:'',placeholder:'Subject'},{key:'keywords',label:'Keywords (comma separated)',type:'text',def:'',placeholder:'pdf, tools, free'}],run:async (f,o)=>{const r=await L.editMetadataPdf(await L.readBuf(f[0]),o);return{blob:new Blob([r.bytes],{type:'application/pdf'}),filename:L.baseName(f[0])+'-metadata.pdf',msg:r.msg};}},
{id:'create-workflow',name:'Create a workflow',cat:'workflows',color:'#1ca66f',icon:'flow',desc:'Merge several PDFs, then compress the result.',multi:true,note:'Workflow: Merge → Compress (re-save). Runs fully in your browser.',run:async f=>{const out=await L.PL.PDFDocument.create();for(const file of f){const d=await L.loadPdfDoc(await L.readBuf(file));const ps=await out.copyPages(d,d.getPageIndices());ps.forEach(p=>out.addPage(p));}const n=out.getPageCount();return{blob:new Blob([await out.save({useObjectStreams:true})],{type:'application/pdf'}),filename:'workflow-merged.pdf',msg:'Workflow done: merged '+f.length+' PDFs ('+n+' pages) and re-saved.'};}},
{id:'create-zip',name:'Create ZIP',cat:'archive',color:'#92400e',icon:'file',desc:'Combine any files into one ZIP archive.',multi:true,note:'Upload any files — they are zipped in your browser and downloaded as one .zip file.',opts:[{key:'compression',label:'Compression',type:'select',options:['Deflate (smaller file)','Store (fast, no compression)'],def:'Deflate (smaller file)'}],run:async (f,o)=>{const files=f.map(x=>({name:x.name,blob:x}));const comp=(o.compression||'').startsWith('Store')?'STORE':'DEFLATE';const r=await L.zipDownload(files,'archive.zip',{compression:comp});return{blob:r.blob,filename:r.filename,msg:'Created ZIP with '+f.length+' file(s) ('+(comp==='DEFLATE'?'deflate compression':'stored, no compression')+').'};}},
{id:'extract-zip',name:'Extract ZIP',cat:'archive',color:'#92400e',icon:'file',desc:'Extract the files inside a ZIP archive.',accept:'.zip,application/zip',note:'Your browser downloads one file — a ZIP with a single file downloads that file directly; multiple files come back as one ZIP.',run:async f=>{const out=await L.unzipFiles(await L.readBuf(f[0]));if(out.length===1)return{blob:out[0].blob,filename:out[0].name,msg:'Extracted 1 file: '+out[0].name};const r=await L.zipDownload(out,'extracted-files.zip');return{blob:r.blob,filename:r.filename,msg:'Extracted '+out.length+' files (downloaded as one ZIP).'};}},
{id:'extract-rar',name:'Extract RAR',cat:'archive',color:'#92400e',icon:'file',desc:'Extract the files inside a RAR archive (RAR4 and RAR5).',accept:'.rar,application/x-rar-compressed,application/vnd.rar',note:'Your browser downloads one file — a RAR with a single file downloads that file directly; multiple files come back as one ZIP.',opts:[{key:'password',label:'Password (if the RAR is protected)',type:'text',def:'',placeholder:'Leave empty if no password'}],run:async (f,o)=>{const out=await L.unrarFiles(await L.readBuf(f[0]),o.password);if(out.length===1)return{blob:out[0].blob,filename:out[0].name,msg:'Extracted 1 file: '+out[0].name};const r=await L.zipDownload(out,'extracted-files.zip');return{blob:r.blob,filename:r.filename,msg:'Extracted '+out.length+' files (downloaded as one ZIP).'};}},
{id:'extract-images',name:'Extract Images from PDF',cat:'convert',color:'#1fb75c',icon:'image',desc:'Render every PDF page to a PNG image.',note:'Page renders: each page is rendered to an image and zipped. Embedded original images are not extracted separately.',opts:[{key:'format',label:'Image format',type:'select',options:['PNG','JPG'],def:'PNG'}],run:async (f,o)=>{const bytes=await L.readBuf(f[0]);const doc=await L.pdfjsDoc(bytes);const fmt=(o.format||'PNG')==='JPG'?'jpg':'png';const files=[];for(let i=1;i<=doc.numPages;i++){files.push({name:'page-'+i+'.'+fmt,blob:await L.renderPageImage(bytes,i,fmt)});}const n=doc.numPages;await doc.destroy();const r=await L.zipDownload(files,'extracted-images.zip');return{blob:r.blob,filename:r.filename,msg:'Rendered '+n+' page(s) to '+(o.format||'PNG')+' at 216 DPI.'};}},
{id:'unit-converter',name:'Unit Converter',cat:'unit',color:'#0078d4',icon:'list',desc:'Convert Length, Weight, Temperature, Volume, Speed, Area and Time.',pure:true,opts:[{key:'value',label:'Value',type:'number',def:'1',placeholder:'e.g. 100'},{key:'category',label:'Category',type:'select',options:['Length','Weight','Temperature','Volume','Speed','Area','Time'],def:'Length'},{key:'from',label:'From',type:'select',options:['mm','cm','m','km','inch','foot','yard','mile'],def:'m'},{key:'to',label:'To',type:'select',options:['mm','cm','m','km','inch','foot','yard','mile'],def:'km'}],run:async (f,o)=>{const v=parseFloat(o.value);if(isNaN(v))throw new Error('Enter a number to convert.');const r=L.convertUnit(o.category||'Length',v,o.from||'m',o.to||'km');const rnd=Math.round(r*1000000)/1000000;return{msg:v+' '+(o.from||'')+' = '+rnd+' '+(o.to||'')+' ('+(o.category||'Length')+')'};}},
{id:'case-converter',name:'Case Converter',cat:'text',color:'#e3008c',icon:'text',desc:'Convert text to UPPERCASE, lowercase, Title Case or Sentence case.',pure:true,opts:[{key:'text',label:'Your text',type:'textarea',def:'',placeholder:'Type or paste your text here'},{key:'mode',label:'Convert to',type:'select',options:['UPPERCASE','lowercase','Title Case','Sentence case'],def:'UPPERCASE'}],run:async (f,o)=>{const t=o.text||'';if(!t)throw new Error('Enter some text first.');let out=t;if(o.mode==='UPPERCASE')out=t.toUpperCase();else if(o.mode==='lowercase')out=t.toLowerCase();else if(o.mode==='Title Case')out=t.replace(/\w\S*/g,w=>w.charAt(0).toUpperCase()+w.slice(1).toLowerCase());else out=t.charAt(0).toUpperCase()+t.slice(1).toLowerCase();return{msg:'Result:\n'+out};}},
{id:'base64-converter',name:'Base64 Encode / Decode',cat:'text',color:'#e3008c',icon:'code',desc:'Encode text to Base64 or decode Base64 back to text.',pure:true,opts:[{key:'text',label:'Your text',type:'textarea',def:'',placeholder:'Type text or Base64 here'},{key:'mode',label:'Action',type:'select',options:['Encode','Decode'],def:'Encode'}],run:async (f,o)=>{const t=o.text||'';if(!t)throw new Error('Enter some text first.');let out;if(o.mode==='Encode'){const bytes=new TextEncoder().encode(t);let bin='';for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);out=btoa(bin);}else{try{const bin=atob(t.replace(/\s/g,''));const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));out=new TextDecoder().decode(bytes);}catch(e){throw new Error('Not valid Base64.');}}return{msg:'Result:\n'+out};}},
{id:'url-converter',name:'URL Encode / Decode',cat:'text',color:'#e3008c',icon:'code',desc:'Encode text for URLs or decode a URL-encoded string.',pure:true,opts:[{key:'text',label:'Your text',type:'textarea',def:'',placeholder:'Type text or a URL here'},{key:'mode',label:'Action',type:'select',options:['Encode','Decode'],def:'Encode'}],run:async (f,o)=>{const t=o.text||'';if(!t)throw new Error('Enter some text first.');let out;if(o.mode==='Encode'){out=encodeURIComponent(t);}else{try{out=decodeURIComponent(t);}catch(e){throw new Error('Not a valid URL-encoded string.');}}return{msg:'Result:\n'+out};}},
{id:'color-converter',name:'Color Converter',cat:'color',color:'#d97706',icon:'image',desc:'Convert colours between HEX, RGB and HSL.',note:'Colour ka preview pehle aur baad me dikhega — format badalne se colour kabhi nahi badalta, sirf usko likhne ka tareeka badalta hai.',pure:true,opts:[{key:'value',label:'Value',type:'text',def:'#00a86b',placeholder:'#00a86b or 0,168,107 or 156,100%,33%'},{key:'format',label:'Input format',type:'select',options:['HEX','RGB','HSL'],def:'HEX'}],run:async (f,o)=>{const v=(o.value||'').trim();if(!v)throw new Error('Enter a colour value.');let rgb=null;if(o.format==='HEX'){rgb=L.hexToRgb(v);if(!rgb)throw new Error('Enter a valid HEX colour, e.g. #00a86b.');}else if(o.format==='RGB'){const p=v.split(',').map(s=>parseFloat(s.trim()));if(p.length!==3||p.some(isNaN))throw new Error('Enter RGB as r,g,b — e.g. 0,168,107.');rgb={r:p[0],g:p[1],b:p[2]};}else{const p=v.split(',').map(s=>parseFloat(s.replace('%','').trim()));if(p.length!==3||p.some(isNaN))throw new Error('Enter HSL as h,s%,l% — e.g. 156,100%,33%.');rgb=L.hslToRgb(p[0],p[1],p[2]);}const hex=L.rgbToHex(rgb.r,rgb.g,rgb.b);const hsl=L.rgbToHsl(rgb.r,rgb.g,rgb.b);return{msg:'HEX: '+hex+'\nRGB: rgb('+Math.round(rgb.r)+', '+Math.round(rgb.g)+', '+Math.round(rgb.b)+')\nHSL: hsl('+hsl.h+', '+hsl.s+'%, '+hsl.l+'%)'};}},
{id:'number-converter',name:'Number Converter',cat:'number',color:'#217346',icon:'list',desc:'Convert numbers between Binary, Decimal, Hexadecimal and Octal.',pure:true,opts:[{key:'value',label:'Number',type:'text',def:'',placeholder:'e.g. 1010 or FF or 255'},{key:'from',label:'From base',type:'select',options:['Binary','Decimal','Hexadecimal','Octal'],def:'Decimal'}],run:async (f,o)=>{const raw=(o.value||'').trim();if(!raw)throw new Error('Enter a number first.');const from=o.from||'Decimal';const base={Binary:2,Decimal:10,Hexadecimal:16,Octal:8}[from];const pref={Binary:/^0b/i,Octal:/^0o/i,Hexadecimal:/^0x/i}[from];let st=pref?raw.replace(pref,''):raw;const okRe={2:/^[01]+$/,10:/^[0-9]+$/,16:/^[0-9a-fA-F]+$/,8:/^[0-7]+$/}[base];if(!okRe.test(st))throw new Error('Not a valid '+from+' number.');const n=parseInt(st,base);return{msg:'Binary: '+n.toString(2)+'\nDecimal: '+n.toString(10)+'\nHexadecimal: '+n.toString(16).toUpperCase()+'\nOctal: '+n.toString(8)};}}
];;
/* --- UI --- */
let current=null, files=[], lastResult=null, filter='all', convertBusy=false;
function renderPills(){
  const el = $('#pills'); if(!el) return;
  el.innerHTML = Object.entries(CAT).map(([k,v])=>`<button class="pill ${filter===k?'active':''}" data-cat="${k}">${v}</button>`).join('');
  document.querySelectorAll('.pill').forEach(b=>b.onclick=()=>{filter=b.dataset.cat;renderPills();renderGrid();});
}
let searchQuery='';
const POPULAR=['merge','split','compress','pdf-to-word','jpg-to-pdf'];
function lsGet(k,def){ try{ const v=JSON.parse(localStorage.getItem(k)); return v==null?def:v; }catch(e){ return def; } }
function lsSet(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }
function getFavs(){ const v=lsGet('pdfmint-favs',[]); return Array.isArray(v)?v:[]; }
function getRecent(){ const v=lsGet('pdfmint-recent',[]); return Array.isArray(v)?v:[]; }
function cardHTML(t){
  const o=OFFICE[t.id]; const ic=o?officeIc(t):`<span class="ic">${svg(I[t.icon]||I.file,t.color)}</span>`; const nc=o?o[0]:t.color;
  const fav=getFavs().includes(t.id);
  return `<a class="card" href="${t.id}.html" target="_blank" rel="noopener"><button type="button" class="fav-star${fav?' on':''}" data-fav="${t.id}" aria-pressed="${fav}" aria-label="${fav?'Remove':'Add'} ${t.name} ${fav?'from':'to'} favorites" title="${fav?'Remove from':'Add to'} favorites">${fav?'\u2605':'\u2606'}</button>${ic}<h3 style="color:${nc}">${t.name}</h3><p>${t.desc}</p><span class="tag">${CAT[t.cat]}</span></a>`;
}
function renderPersonal(){
  const favEl=$('#fav-section'), recEl=$('#recent-section'); if(!favEl&&!recEl) return;
  const favTools=getFavs().map(id=>TOOLS.find(t=>t.id===id)).filter(Boolean);
  if(favEl){ favEl.style.display=favTools.length?'':'none';
    favEl.innerHTML=favTools.length?'<h2>My Favorite Tools</h2><div class="grid">'+favTools.map(cardHTML).join('')+'</div>':''; }
  const recTools=getRecent().slice(0,6).map(id=>TOOLS.find(t=>t.id===id)).filter(Boolean);
  if(recEl){ recEl.style.display=recTools.length?'':'none';
    recEl.innerHTML=recTools.length?'<h2>Recently Used</h2><div class="grid">'+recTools.map(cardHTML).join('')+'</div>':''; }
}
function renderGrid(){
  const el = $('#grid'); if(!el) return;
  const q=searchQuery.trim().toLowerCase();
  const list = TOOLS.filter(t=>(filter==='all'||t.cat===filter)&&(!q||(t.name+' '+t.desc+' '+(CAT[t.cat]||'')).toLowerCase().includes(q)));
  if(!list.length){
    const pop=POPULAR.map(id=>TOOLS.find(t=>t.id===id)).filter(Boolean);
    el.innerHTML='<div class="no-results"><p>No tools match your search. Try a word like \u201Cmerge\u201D, \u201Ccompress\u201D or \u201Cjpg\u201D.</p><p><strong>Popular tools:</strong> '+pop.map(t=>`<a href="${t.id}.html" target="_blank" rel="noopener">${t.name}</a>`).join(' \u00B7 ')+'</p></div>';
    return;
  }
  el.innerHTML = list.map(cardHTML).join('');
}
function initHomepage(){
  const grid=$('#grid'); if(!grid) return;
  const pills=$('#pills');
  const wrap=document.createElement('div');
  wrap.innerHTML='<div class="tool-search"><input type="search" id="tool-search" placeholder="Search '+TOOLS.length+' tools\u2026 (Ctrl+K)" aria-label="Search tools" autocomplete="off"></div>'
    +'<section class="personal" id="fav-section" style="display:none"></section>'
    +'<section class="personal" id="recent-section" style="display:none"></section>';
  if(pills&&pills.parentNode) pills.parentNode.insertBefore(wrap,pills); else grid.parentNode.insertBefore(wrap,grid);
  const inp=$('#tool-search');
  inp.addEventListener('input',()=>{ searchQuery=inp.value; renderGrid(); });
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){ e.preventDefault(); inp.focus(); inp.select(); }
  });
  renderPersonal();
}
document.addEventListener('click',e=>{
  const star=e.target.closest?e.target.closest('[data-fav]'):null; if(!star) return;
  e.preventDefault(); e.stopPropagation();
  const id=star.dataset.fav; let favs=getFavs();
  favs=favs.includes(id)?favs.filter(x=>x!==id):[...favs,id];
  lsSet('pdfmint-favs',favs); renderGrid(); renderPersonal();
});
function bindToolLinks(){
  document.querySelectorAll('[data-goto]').forEach(a=>{ a.href = a.dataset.goto+'.html'; a.target = '_blank'; a.rel = 'noopener'; });
}
function openTool(id){
  current = TOOLS.find(t=>t.id===id); if(!current) return;
  lsSet('pdfmint-recent',[id,...getRecent().filter(x=>x!==id)].slice(0,12));
  files=[]; lastResult=null;
  $('#panel-title').textContent = current.name;
  $('#panel-desc').textContent = current.desc;
  const note = $('#panel-note');
  if(current.note){ note.style.display='block'; note.textContent = current.note; note.className='note'+(current.warn?' warn':''); }
  else note.style.display='none';
  $('#panel-options').innerHTML = (current.opts||[]).map(o=>{
    if(o.type==='select') return `<div class="row"><label>${o.label}</label><select data-opt="${o.key}">${o.options.map(v=>`<option ${v===o.def?'selected':''}>${v}</option>`).join('')}</select></div>`;
    if(o.type==='textarea') return `<div class="row"><label>${o.label}</label><textarea data-opt="${o.key}" placeholder="${o.placeholder||''}" style="flex:1;min-width:200px">${o.def||''}</textarea></div>`;
    return `<div class="row"><label>${o.label}</label><input type="${o.type}" data-opt="${o.key}" value="${o.def||''}" placeholder="${o.placeholder||''}" style="flex:1;min-width:200px"></div>`;
  }).join('');
  if(current&&current.id==='image-resizer'){const ps=document.querySelector('[data-opt="preset"]');if(ps){const PRE={'Passport 35x45mm (413x531)':['413','531'],'2x2 inch (600x600)':['600','600'],'3x4 cm (354x472)':['354','472'],'Instagram Post (1080x1080)':['1080','1080'],'YouTube Thumbnail (1280x720)':['1280','720'],'Facebook Profile (170x170)':['170','170'],'WhatsApp DP (640x640)':['640','640']};ps.onchange=()=>{const v=PRE[ps.value];const w=document.querySelector('[data-opt="width"]'),h=document.querySelector('[data-opt="height"]');if(v&&w&&h){w.value=v[0];h.value=v[1];}};}}
  if(current&&current.id==='image-resizer'){
    const keep={};
    document.querySelectorAll('[data-opt]').forEach(el=>keep[el.dataset.opt]=el);
    const po=document.querySelector('#panel-options');
    po.innerHTML='<div class="rz-wrap">'
      +'<div class="rz-units">'
      +'<label><input type="radio" name="rz-unit" value="Pixel" checked> Pixel</label>'
      +'<label><input type="radio" name="rz-unit" value="Centimeter"> Centimeter</label>'
      +'<label><input type="radio" name="rz-unit" value="Inch"> Inch</label></div>'
      +'<div class="rz-aspect">Maintain Aspect Ratio <input type="checkbox" id="rz-aspect" checked></div>'
      +'<div class="rz-dims"><input type="number" id="rz-w" placeholder="Width (px)"><span class="x">X</span>'
      +'<input type="number" id="rz-h" placeholder="Height (px)"></div>'
      +'<div class="rz-output"><span>Output:</span>'
      +'<label><input type="radio" name="rz-fmt" value="JPEG" checked> JPEG</label>'
      +'<label><input type="radio" name="rz-fmt" value="PNG"> PNG</label>'
      +'<label><input type="radio" name="rz-fmt" value="WEBP"> WEBP</label></div>'
      +'<div class="rz-target" style="background:#fff7e6;border:2px solid #ffb300;border-radius:12px;padding:14px;margin:16px auto;max-width:640px"><b style="color:#b26a00">Target Size * (compulsory)</b><br>'
      +'<input type="number" id="rz-tkb" placeholder="KB me, jaise 50"> <b>KB</b> ya '
      +'<input type="number" id="rz-tmb" placeholder="MB me, jaise 2"> <b>MB</b></div>'
      +'<div class="rz-more" id="rz-more"></div>'
      +'<p class="rz-note"><strong>Note:-</strong> You can resize 10 images at once.</p></div>';
    const more=po.querySelector('#rz-more');
    ['preset','mode','percent','quality','rotate','flip','background'].forEach(k=>{
      if(keep[k]){ const row=keep[k].closest('.row'); if(row) more.appendChild(row); }
    });
    const hidden=(key,val)=>{ const i=document.createElement('input');
      i.type='hidden'; i.dataset.opt=key; i.value=val; po.appendChild(i); return i; };
    const unitH=hidden('unit','Pixel'), aspectH=hidden('aspect','Yes'),
          fmtH=hidden('format','JPEG'), wH=hidden('width',''), hH=hidden('height',''),
          tkH=hidden('targetkb',''), tmH=hidden('targetmb','');
    po.querySelectorAll('[name="rz-unit"]').forEach(r=>r.onchange=()=>{
      unitH.value=r.value;
      const u=r.value==='Pixel'?'px':r.value==='Centimeter'?'cm':'inch';
      po.querySelector('#rz-w').placeholder='Width ('+u+')';
      po.querySelector('#rz-h').placeholder='Height ('+u+')';
    });
    po.querySelector('#rz-aspect').onchange=e=>aspectH.value=e.target.checked?'Yes':'No';
    po.querySelectorAll('[name="rz-fmt"]').forEach(r=>r.onchange=()=>fmtH.value=r.value);
    po.querySelector('#rz-w').oninput=e=>wH.value=e.target.value;
    po.querySelector('#rz-h').oninput=e=>hH.value=e.target.value;
    po.querySelector('#rz-tkb').oninput=e=>{tkH.value=e.target.value;e.target.style.outline='';};
    po.querySelector('#rz-tmb').oninput=e=>tmH.value=e.target.value;
    const ps=po.querySelector('[data-opt="preset"]');
    if(ps){ const PRE={'Passport 35x45mm (413x531)':['413','531'],'2x2 inch (600x600)':['600','600'],'3x4 cm (354x472)':['354','472'],'Instagram Post (1080x1080)':['1080','1080'],'YouTube Thumbnail (1280x720)':['1280','720'],'Facebook Profile (170x170)':['170','170'],'WhatsApp DP (640x640)':['640','640']};
      ps.onchange=()=>{ const v=PRE[ps.value]; if(v){ po.querySelector('#rz-w').value=v[0]; po.querySelector('#rz-h').value=v[1]; wH.value=v[0]; hH.value=v[1]; } }; }
    const cb=document.querySelector('#convert-btn');
    cb.textContent='Resize Image'; cb.classList.add('rz-btn');
    cb.style.cssText='background:#3f51b5;font-size:21px;padding:16px 52px;border-radius:6px';
  } else {
    const cb=document.querySelector('#convert-btn');
    cb.textContent='Convert'; cb.classList.remove('rz-btn'); cb.style.cssText='';
  }
  if(current&&current.id==='unit-converter'){const UNITS={Length:['mm','cm','m','km','inch','foot','yard','mile'],Weight:['mg','g','kg','tonne','oz','lb'],Temperature:['Celsius','Fahrenheit','Kelvin'],Volume:['ml','l','m3','cup','pint','gallon','fl oz'],Speed:['m/s','km/h','mph','knot'],Area:['m2','km2','hectare','acre','sq ft','sq in'],Time:['ms','s','min','hour','day','week']};const cat=document.querySelector('[data-opt="category"]'),from=document.querySelector('[data-opt="from"]'),to=document.querySelector('[data-opt="to"]');if(cat&&from&&to){const fill=()=>{const u=UNITS[cat.value]||UNITS.Length;const mk=sel=>{const cur=sel.value;sel.innerHTML=u.map(x=>'<option '+(x===cur?'selected':'')+'>'+x+'</option>').join('');};mk(from);mk(to);};fill();cat.onchange=fill;}}
  if(current&&current.id==='color-converter'){const pv=document.createElement('div');pv.id='color-live-preview';pv.style.marginTop='10px';document.querySelector('#panel-options').appendChild(pv);const valEl=document.querySelector('[data-opt="value"]'),fmtEl=document.querySelector('[data-opt="format"]');const upd=()=>{const v=(valEl?valEl.value:'').trim();const f=fmtEl?fmtEl.value:'HEX';let rgb=null;try{if(f==='HEX'){rgb=L.hexToRgb(v);}else if(f==='RGB'){const p=v.split(',').map(s=>parseFloat(s.trim()));if(p.length===3&&p.every(n=>!isNaN(n)))rgb={r:p[0],g:p[1],b:p[2]};}else{const p=v.split(',').map(s=>parseFloat(s.replace('%','').trim()));if(p.length===3&&p.every(n=>!isNaN(n)))rgb=L.hslToRgb(p[0],p[1],p[2]);}}catch(e){rgb=null;}if(rgb){const hex=L.rgbToHex(rgb.r,rgb.g,rgb.b);pv.innerHTML='<div style="font-weight:800;margin-bottom:6px">Aapka colour — pehle kaisa dikhta hai:</div><div style="background:'+hex+';height:70px;border-radius:10px;border:1px solid #bbb"></div><div style="font-size:13px;margin-top:4px">'+L.esc(v)+' ('+L.esc(f)+')</div>';}else{pv.innerHTML='<div style="font-size:13px;color:#888">Sahi colour likho to yahan uska preview dikhega.</div>';}};if(valEl)valEl.addEventListener('input',upd);if(fmtEl)fmtEl.addEventListener('change',upd);upd();}
  if(current&&current.id==='upscale-image'){const ms=document.querySelector('[data-opt="mode"]');if(ms){ms.addEventListener('change',()=>{if(ms.value==='AI (ESRGAN, beta)'){if(L.preloadAIUpscaler){try{L.preloadAIUpscaler();}catch(e){}} maybeAutoStartAI();}});}}
  restorePrefs();
  /* Exam-form pages (SSC/IBPS photo-signature etc.) set
     window.PDFMINT_PRESET before app.js loads. Apply it after
     restorePrefs() so the exact width/height/target KB win over any
     remembered options. Pages without a preset are untouched. */
  if(current&&current.id==='image-resizer'&&window.PDFMINT_PRESET){
    const P=window.PDFMINT_PRESET;
    const setField=(id,val)=>{ const el=document.querySelector(id); if(el&&val!=null) el.value=val; };
    const setOpt=(key,val)=>{ const el=document.querySelector('[data-opt="'+key+'"]'); if(el&&val!=null) el.value=val; };
    setField('#rz-w',P.width); setField('#rz-h',P.height);
    setField('#rz-tkb',P.targetkb); setField('#rz-tmb','');
    setOpt('width',P.width); setOpt('height',P.height);
    setOpt('targetkb',P.targetkb); setOpt('targetmb','');
    setOpt('unit','Pixel'); setOpt('mode','Pixels');
    setOpt('preset','Custom'); setOpt('format','JPEG');
    setOpt('aspect','No');
    const asp=document.querySelector('#rz-aspect'); if(asp) asp.checked=false;
    document.querySelectorAll('[name="rz-unit"]').forEach(r=>{ r.checked=(r.value==='Pixel'); });
    document.querySelectorAll('[name="rz-fmt"]').forEach(r=>{ r.checked=(r.value==='JPEG'); });
    const wEl=document.querySelector('#rz-w'), hEl=document.querySelector('#rz-h');
    if(wEl) wEl.placeholder='Width (px)';
    if(hEl) hEl.placeholder='Height (px)';
  }
  const fi = $('#file-input');
  fi.accept = current.accept || (current.id.includes('pdf')||current.cat==='convert'||current.cat==='organize'||current.cat==='edit'||current.cat==='optimize'||current.cat==='intelligence'||current.cat==='workflows' ? '' : '');
  fi.multiple = !!current.multi;
  if(current.accept) fi.accept = current.accept;
  else if(/pdf|word|excel|powerpoint|epub|text|html/.test(current.id)) fi.accept = '';
  $('#filelist').textContent=''; $('#status').textContent=''; $('#download-btn').style.display='none';
  $('#drop').style.display = current.pure ? 'none' : '';
  $('#convert-btn').disabled = convertBusy ? true : !current.pure;
  $('#progress').style.display='none';
  $('#panel').classList.add('open');
  const panelEl = $('#panel'); if (panelEl.scrollIntoView) panelEl.scrollIntoView({behavior:'smooth'});
  location.hash = 'tool-'+id;
}
function setFiles(list){
  files = [...list];
  renderPreviews();
  $('#convert-btn').disabled = convertBusy ? true : !files.length;
  maybeAutoStartAI();
}
/* Upload preview: har tool ke upload box me file dikhti hai; photo ho to
   wahi Crop bhi ho sakta hai (crop ke baad wahi file convert hoti hai). */
function renderPreviews(){
  const box=$('#filelist'); if(!box) return;
  box.innerHTML='';
  files.forEach((f,i)=>{
    const card=document.createElement('div'); card.className='file-card';
    const isImg=/^image\//.test(f.type||'')||/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name);
    if(isImg){
      const im=document.createElement('img'); im.className='file-thumb'; im.alt=f.name;
      im.src=URL.createObjectURL(f); card.appendChild(im);
    } else {
      const ic=document.createElement('div'); ic.className='file-icon';
      ic.textContent=(f.name.split('.').pop()||'FILE').toUpperCase().slice(0,5);
      card.appendChild(ic);
    }
    const meta=document.createElement('div'); meta.className='file-meta';
    meta.innerHTML='<strong></strong><span>'+fmtSize(f.size)+'</span>';
    meta.querySelector('strong').textContent=f.name;
    card.appendChild(meta);
    if(isImg){
      const cb=document.createElement('button'); cb.type='button'; cb.className='btn small crop-btn';
      cb.textContent='Crop'; cb.onclick=ev=>{ev.stopPropagation(); openCrop(i);};
      card.appendChild(cb);
    }
    const rb=document.createElement('button'); rb.type='button'; rb.className='btn small remove-btn';
    rb.textContent='Remove'; rb.onclick=ev=>{ev.stopPropagation(); files.splice(i,1); renderPreviews();
      $('#convert-btn').disabled = convertBusy ? true : !files.length;};
    card.appendChild(rb);
    box.appendChild(card);
  });
}
function openCrop(idx){
  const f=files[idx]; if(!f) return;
  const url=URL.createObjectURL(f);
  const ov=document.createElement('div'); ov.className='crop-overlay';
  ov.innerHTML='<div class="crop-box"><h3>Photo Crop Karo</h3>'
    +'<p class="crop-hint">Box ko kheench kar jagah chuno, kone se size badlo. Phir Apply Crop dabao.</p>'
    +'<div class="crop-stage"><img alt="Crop preview"><div class="crop-sel"><div class="crop-handle"></div></div></div>'
    +'<div class="crop-actions"><button type="button" class="btn small" data-a="full">Full Photo</button>'
    +'<button type="button" class="btn small" data-a="square">Square 1:1</button>'
    +'<button type="button" class="btn small" data-a="passport">Passport</button>'
    +'<button type="button" class="btn small crop-cancel">Cancel</button>'
    +'<button type="button" class="btn small green crop-apply">Apply Crop</button></div></div>';
  document.body.appendChild(ov);
  const img=ov.querySelector('img'), stage=ov.querySelector('.crop-stage'), sel=ov.querySelector('.crop-sel');
  let selRect=null;
  const setSel=r=>{ selRect=r;
    sel.style.left=r.x+'px'; sel.style.top=r.y+'px';
    sel.style.width=r.w+'px'; sel.style.height=r.h+'px'; };
  img.onload=()=>{
    const W=img.clientWidth,H=img.clientHeight;
    setSel({x:W*0.1,y:H*0.1,w:W*0.8,h:H*0.8});
  };
  img.src=url;
  let drag=null;
  const pos=e=>{ const r=stage.getBoundingClientRect();
    const t=e.touches?e.touches[0]:e;
    return {x:t.clientX-r.left, y:t.clientY-r.top}; };
  sel.addEventListener('pointerdown',e=>{
    const p=pos(e);
    const onHandle=e.target.classList.contains('crop-handle');
    drag={mode:onHandle?'resize':'move',sx:p.x,sy:p.y,start:{...selRect}};
    sel.setPointerCapture(e.pointerId); e.preventDefault();
  });
  sel.addEventListener('pointermove',e=>{
    if(!drag) return;
    const p=pos(e), W=img.clientWidth, H=img.clientHeight;
    let r={...drag.start};
    if(drag.mode==='move'){
      r.x=Math.min(Math.max(0,drag.start.x+(p.x-drag.sx)),W-r.w);
      r.y=Math.min(Math.max(0,drag.start.y+(p.y-drag.sy)),H-r.h);
    } else {
      r.w=Math.min(Math.max(30,drag.start.w+(p.x-drag.sx)),W-r.x);
      r.h=Math.min(Math.max(30,drag.start.h+(p.y-drag.sy)),H-r.y);
    }
    setSel(r);
  });
  sel.addEventListener('pointerup',()=>drag=null);
  ov.querySelector('[data-a="full"]').onclick=()=>setSel({x:0,y:0,w:img.clientWidth,h:img.clientHeight});
  const ratio=r=>{ const W=img.clientWidth,H=img.clientHeight;
    let w=W*0.8,h=w/r; if(h>H*0.9){h=H*0.9;w=h*r;}
    setSel({x:(W-w)/2,y:(H-h)/2,w:w,h:h}); };
  ov.querySelector('[data-a="square"]').onclick=()=>ratio(1);
  ov.querySelector('[data-a="passport"]').onclick=()=>ratio(413/531);
  ov.querySelector('.crop-cancel').onclick=()=>{ov.remove();URL.revokeObjectURL(url);};
  ov.querySelector('.crop-apply').onclick=()=>{
    const sx=img.naturalWidth/img.clientWidth, sy=img.naturalHeight/img.clientHeight;
    const cx=Math.round(selRect.x*sx), cy=Math.round(selRect.y*sy);
    const cw=Math.max(1,Math.round(selRect.w*sx)), ch=Math.max(1,Math.round(selRect.h*sy));
    const cv=document.createElement('canvas'); cv.width=cw; cv.height=ch;
    cv.getContext('2d').drawImage(img,cx,cy,cw,ch,0,0,cw,ch);
    const type=/png$/i.test(f.name)?'image/png':'image/jpeg';
    cv.toBlob(b=>{
      if(b){ files[idx]=new File([b],f.name,{type:type}); renderPreviews();
        $('#status').textContent='Crop ho gaya: '+cw+'x'+ch+' px. Ab Convert dabao.'; }
      ov.remove(); URL.revokeObjectURL(url);
    },type,0.95);
  };
}
/* Pixelcut-style auto-start (upscale-image AI mode only): upload a photo while AI
   is selected, or switch to AI with a photo loaded, and the upscale starts by
   itself — no Convert press needed. Single file only; multi-file stays manual. */
function shouldAutoStartAI(toolId, fileCount, modeValue){
  return toolId==='upscale-image' && fileCount===1 && modeValue==='AI (ESRGAN, beta)';
}
function maybeAutoStartAI(){
  if(!current) return;
  const ms=document.querySelector('[data-opt="mode"]');
  if(shouldAutoStartAI(current.id, files.length, ms?ms.value:'')) runConvert();
}
$('#upload-btn').onclick = ()=> $('#file-input').click();
$('#file-input').onchange = e => setFiles(e.target.files);
const drop = $('#drop');
['dragover','dragenter'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('over');}));
['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('over');}));
drop.addEventListener('drop',e=>setFiles(e.dataTransfer.files));
$('#close-btn').onclick = ()=>{ $('#panel').classList.remove('open'); history.replaceState(null,'',location.pathname); };
$('#download-btn').onclick = ()=>{ if(lastResult) L.downloadBlob(lastResult.blob, lastResult.filename); };
$('#convert-btn').onclick = runConvert;
async function runConvert(){
  if(!current||(!files.length && !current.pure)) return;
  if(convertBusy) return; convertBusy=true;
  const btn=$('#convert-btn'); btn.disabled=true;
  const prog=$('#progress'); prog.style.display='block'; prog.firstElementChild.style.width='5%';
  const setP = p=>{ prog.firstElementChild.style.width=Math.max(5,Math.min(100,p))+'%'; };
  const opts={}; document.querySelectorAll('[data-opt]').forEach(el=>opts[el.dataset.opt]=el.value);
  if(current.id==='image-resizer' && !(parseFloat(opts.targetkb)>0) && !(parseFloat(opts.targetmb)>0)){
    convertBusy=false; btn.disabled=false; prog.style.display='none';
    $('#status').textContent='Target size compulsory hai — KB ya MB me se kisi ek me target size likho (jaise 50 KB ya 2 MB), phir Convert dabao.';
    const tk=document.querySelector('#rz-tkb')||document.querySelector('[data-opt="targetkb"]'); if(tk){ tk.focus(); tk.style.outline='3px solid #e63946'; tk.scrollIntoView({behavior:'smooth',block:'center'}); }
    return;
  }
  $('#status').textContent='Working… your files never leave this device.';
  try{
    const res = await current.run(files, opts, setP);
    setP(100); lastResult=res;
    if(res.blob){
      const outSize = ' Output size: '+fmtSize(res.blob.size)+'.';
      $('#status').textContent = 'Done. '+(res.msg||'')+outSize;
      const dl=$('#download-btn'); dl.style.display='inline-block'; dl.textContent='Download '+(res.filename||'');
      L.downloadBlob(res.blob, res.filename);
      $('#status').textContent += '\nDownload started automatically — use the Download button to save it again.';
      afterConvert();
    } else {
      $('#download-btn').style.display='none';
      if(current.id==='color-converter'){
        const m=/(#[0-9a-fA-F]{6})/.exec(res.msg||'');
        const hex=m?m[1]:'#000000';
        const sw=(t,v)=>'<div style="flex:1;min-width:150px"><div style="background:'+hex+';height:84px;border-radius:10px;border:1px solid #bbb"></div><div style="font-weight:800;margin-top:6px">'+t+'</div><div style="font-size:13px;word-break:break-word">'+v+'</div></div>';
        $('#status').innerHTML='Done. <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px">'+sw('Pehle — Input colour ('+L.esc(opts.format||'HEX')+')',L.esc((opts.value||'').trim()))+sw('Baad me — Converted colour',L.esc((res.msg||'').split(String.fromCharCode(10)).join(' · ')))+'</div><p style="margin:8px 0 0;font-size:13px">Format badalne se colour wahi rehta hai — isiliye dono boxes ek jaise dikhte hain.</p>';
      } else {
        $('#status').textContent = 'Done. '+(res.msg||'');
      }
      afterConvert();
    }
  }catch(err){
    console.error(err);
    $('#status').textContent = 'Error: '+(err.message||err)+'\nTip: check the file is not password-protected and try again.';
  }finally{ convertBusy=false; btn.disabled=current&&current.pure?false:!files.length; }
}

/* --- Engagement: remembered options, confetti, share, drag anywhere --- */
const PREF_SKIP=['password','value','text'];
function savePrefs(){
  if(!current) return;
  const o={};
  document.querySelectorAll('[data-opt]').forEach(el=>{ if(!PREF_SKIP.includes(el.dataset.opt)) o[el.dataset.opt]=el.value; });
  lsSet('pdfmint-opts-'+current.id,o);
}
function restorePrefs(){
  if(!current) return;
  const saved=lsGet('pdfmint-opts-'+current.id,{});
  document.querySelectorAll('[data-opt]').forEach(el=>{
    const k=el.dataset.opt;
    if(!PREF_SKIP.includes(k)&&saved&&saved[k]!=null){
      if(el.tagName==='SELECT'){ if([...el.options].some(op=>op.value===saved[k])) el.value=saved[k]; }
      else el.value=saved[k];
    }
    el.addEventListener('change',savePrefs);
    el.addEventListener('input',savePrefs);
  });
  if(current.id==='unit-converter'){
    const cat=document.querySelector('[data-opt="category"]');
    if(cat){ cat.dispatchEvent(new Event('change'));
      ['from','to'].forEach(k=>{ const el=document.querySelector('[data-opt="'+k+'"]');
        if(el&&saved&&saved[k]!=null&&[...el.options].some(op=>op.value===saved[k])) el.value=saved[k]; }); }
  }
  if(current.id==='color-converter'){
    const v=document.querySelector('[data-opt="value"]'); if(v) v.dispatchEvent(new Event('input'));
  }
}
function confetti(){
  try{
    if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv=document.createElement('canvas');
    cv.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
    cv.width=window.innerWidth; cv.height=window.innerHeight;
    document.body.appendChild(cv);
    const cx=cv.getContext('2d');
    const colors=['#00a86b','#007a4d','#ffd166','#06d6a0','#118ab2','#ef476f'];
    const parts=Array.from({length:90},()=>({x:Math.random()*cv.width,y:-20-Math.random()*cv.height*0.3,w:6+Math.random()*6,h:8+Math.random()*8,vy:2.5+Math.random()*3.5,vx:-1.5+Math.random()*3,r:Math.random()*Math.PI,vr:-0.1+Math.random()*0.2,c:colors[Math.floor(Math.random()*colors.length)]}));
    let frames=0;
    (function tick(){
      cx.clearRect(0,0,cv.width,cv.height);
      parts.forEach(pt=>{ pt.x+=pt.vx; pt.y+=pt.vy; pt.r+=pt.vr;
        cx.save(); cx.translate(pt.x,pt.y); cx.rotate(pt.r); cx.fillStyle=pt.c; cx.fillRect(-pt.w/2,-pt.h/2,pt.w,pt.h); cx.restore(); });
      if(++frames<110) requestAnimationFrame(tick); else cv.remove();
    })();
  }catch(e){}
}
function afterConvert(){
  confetti();
  const panel=$('#panel'); if(!panel||!current) return;
  const old=$('#after-convert'); if(old) old.remove();
  const url=location.origin+location.pathname;
  const rel=[...document.querySelectorAll('.related-tools a')].slice(0,3);
  const relHTML=rel.length?'<div class="try-next"><strong>Try next:</strong> '+rel.map(a=>'<a href="'+a.getAttribute('href')+'" target="_blank" rel="noopener">'+a.textContent+'</a>').join('')+'</div>':'';
  const div=document.createElement('div');
  div.id='after-convert'; div.className='after-convert';
  div.innerHTML='<div class="row after-row">'
    +'<button type="button" class="btn" id="convert-another">Convert another file</button>'
    +'<a class="btn green" target="_blank" rel="noopener" href="https://wa.me/?text='+encodeURIComponent('Try '+current.name+' free on PDFMINT: '+url)+'">Share on WhatsApp</a>'
    +'<button type="button" class="btn ghost" id="copy-link">Copy link</button></div>'+relHTML;
  panel.appendChild(div);
  $('#convert-another').onclick=()=>{
    files=[]; lastResult=null;
    $('#filelist').textContent=''; $('#status').textContent='';
    $('#download-btn').style.display='none';
    const fi=$('#file-input'); if(fi) fi.value='';
    $('#convert-btn').disabled=!current.pure;
    div.remove();
    const dropEl=$('#drop'); if(dropEl&&dropEl.scrollIntoView) dropEl.scrollIntoView({behavior:'smooth'});
  };
  $('#copy-link').onclick=async ev=>{
    const btn=ev.currentTarget;
    try{ await navigator.clipboard.writeText(url); }
    catch(e){ const ta=document.createElement('textarea'); ta.value=url; document.body.appendChild(ta); ta.select(); try{document.execCommand('copy');}catch(_){} ta.remove(); }
    btn.textContent='Link copied!';
    setTimeout(()=>{ btn.textContent='Copy link'; },2000);
  };
}
(function dragAnywhere(){
  let depth=0, overlay=null;
  function show(){
    if(!overlay){ overlay=document.createElement('div'); overlay.className='drop-overlay';
      overlay.innerHTML='<div>Drop your file here</div>'; document.body.appendChild(overlay); }
    overlay.style.display='flex';
  }
  function hide(){ if(overlay) overlay.style.display='none'; depth=0; }
  window.addEventListener('dragenter',e=>{
    if(!current||current.pure) return;
    if(e.dataTransfer&&[...(e.dataTransfer.types||[])].includes('Files')){ depth++; show(); }
  });
  window.addEventListener('dragover',e=>{ if(current&&!current.pure) e.preventDefault(); });
  window.addEventListener('dragleave',()=>{ if(--depth<=0) hide(); });
  window.addEventListener('drop',e=>{
    if(!current||current.pure) return;
    e.preventDefault(); hide();
    if(e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files.length) setFiles(e.dataTransfer.files);
  });
})();

initHomepage(); renderPills(); renderGrid(); bindToolLinks();
window.PDFLoverApp = { openTool, setFiles, TOOLS };
if(location.hash.startsWith('#tool-')) openTool(location.hash.slice(6));

/* Full-site animation: scroll reveal with stagger (cards, sections, panel, hero) */
try{
  var rvEls=Array.prototype.slice.call(document.querySelectorAll('.card,.section-card,.panel,.hero,.seo-copy'));
  if(!('IntersectionObserver' in window)){rvEls.forEach(function(el){el.classList.add('in');});}
  else{
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var t=e.target;t.classList.add('in');setTimeout(function(){t.style.transitionDelay='0s';t.classList.remove('rv');},1100);io.unobserve(t);}});},{threshold:.1});
    rvEls.forEach(function(el,i){el.classList.add('rv');el.style.transitionDelay=((i%8)*50)+'ms';io.observe(el);});
  }
}catch(e){}

/* Engage widgets (Like / Subscribe / Comment) — Firebase from the official CDN, then engage.js.
   Each script is attempted in order but a blocked CDN never breaks the chain:
   engage.js loads anyway and renders the section in a degraded state. */
(function(){
  function loadScript(src){
    return new Promise(function(res){
      var s=document.createElement('script');
      s.src=src; s.async=true;
      s.onload=function(){res(true);};
      s.onerror=function(){res(false);};
      document.head.appendChild(s);
    });
  }
  function start(){
    loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js')
      .then(function(){ return loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js'); })
      .then(function(){ return loadScript('assets/js/engage.js'); });
  }
  if(document.readyState==='complete') start();
  else window.addEventListener('load', start);
})();
