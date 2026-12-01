// Real PowerPoint export. A .pptx is a zip of XML parts plus the pictures (an open standard, ECMA-376). PptxGenJS writes the
// package in the browser; we then add what it has no option for: a fade transition and an auto-advance time on every slide,
// which are plain <p:transition> elements in each slide's XML.

export interface ExportSlide { image: string; caption: string; narration: string; durationMs: number }

export const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

/** <p:transition> for one slide: a medium fade, and advance after `ms` (clicking also advances). */
export const transitionXml = (ms: number): string => `<p:transition spd="med" advClick="1" advTm="${Math.max(0, Math.round(ms))}"><p:fade/></p:transition>`;

/** Inserts the transition where the PresentationML schema wants it: after <p:clrMapOvr>, before <p:timing> / <p:extLst>. */
export function addTransition(xml: string, ms: number): string {
  if (xml.includes('<p:transition')) return xml;
  const cSldEnd = xml.indexOf('</p:cSld>');
  if (cSldEnd < 0) return xml;
  const clr = xml.indexOf('</p:clrMapOvr>', cSldEnd);
  let from = cSldEnd + '</p:cSld>'.length;
  if (clr >= 0) from = clr + '</p:clrMapOvr>'.length;
  else {
    const selfClosed = /<p:clrMapOvr\b[^>]*\/>/.exec(xml.slice(cSldEnd));
    if (selfClosed) from = cSldEnd + selfClosed.index + selfClosed[0].length;
  }
  const m = /<p:timing|<p:extLst|<\/p:sld>/.exec(xml.slice(from));
  const at = m ? from + m.index : xml.length;
  return xml.slice(0, at) + transitionXml(ms) + xml.slice(at);
}

const stripScheme = (dataUrl: string) => dataUrl.replace(/^data:/, '');

/** Builds the .pptx: one full-bleed 16:9 picture per slide, the caption as a band at the bottom, the narration as speaker notes. */
export async function buildPptx(slides: ExportSlide[], title: string): Promise<Blob> {
  const [{ default: PptxGenJS }, { default: JSZip }] = await Promise.all([import('pptxgenjs'), import('jszip')]);
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 in, 16:9
  pptx.title = title || 'Avatar Studios slideshow';
  pptx.author = 'Avatar Studios';
  for (const sl of slides) {
    const s = pptx.addSlide();
    s.background = { color: '000000' };
    s.addImage({ data: stripScheme(sl.image), x: 0, y: 0, w: '100%', h: '100%' });
    if (sl.caption.trim()) {
      s.addText(sl.caption, { x: 0.4, y: 6.3, w: 12.53, h: 0.85, align: 'center', valign: 'middle', fontSize: 28, bold: true, color: 'F5D78A', fontFace: 'Arial', fill: { color: '000000', transparency: 40 } });
    }
    if (sl.narration.trim()) s.addNotes(sl.narration);
  }
  const buf = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
  const zip = await JSZip.loadAsync(buf);
  for (let i = 0; i < slides.length; i++) {
    const path = `ppt/slides/slide${i + 1}.xml`;
    const f = zip.file(path);
    if (!f) continue;
    zip.file(path, addTransition(await f.async('string'), slides[i].durationMs));
  }
  const bytes = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  return new Blob([bytes], { type: PPTX_MIME });
}

/** Browser or Node: the slide pictures as a .zip (slide-01.jpg ...) plus a captions.txt. */
export async function buildImageZip(slides: ExportSlide[]): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const lines: string[] = [];
  slides.forEach((sl, i) => {
    const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(sl.image);
    if (!m) return;
    const n = String(i + 1).padStart(2, '0');
    zip.file(`slide-${n}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`, m[2], { base64: true });
    lines.push(`Slide ${n}: ${sl.caption}`, sl.narration ? `  Narration: ${sl.narration}` : '');
  });
  zip.file('captions.txt', lines.filter(Boolean).join('\n') + '\n');
  const bytes = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  return new Blob([bytes], { type: 'application/zip' });
}
