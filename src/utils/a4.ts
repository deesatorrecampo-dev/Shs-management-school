// A4 portrait print and PDF download for one on-screen form.
export function printA4(el: HTMLElement, pageSize = 'A4 portrait') {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  const styles = Array.from(document.querySelectorAll('style,link[rel="stylesheet"]')).map((n) => n.outerHTML).join('');
  doc.open();
  doc.write(`<!doctype html><html><head>${styles}<style>@page{size:${pageSize};margin:10mm}body{background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${el.outerHTML}</body></html>`);
  doc.close();
  window.setTimeout(() => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    window.setTimeout(() => frame.remove(), 60000);
  }, 600);
}

export async function downloadA4(el: HTMLElement, fileName: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  const canvas = await html2canvas(el, {
    scale: 2,
    backgroundColor: '#ffffff',
    windowWidth: 1100,
    ignoreElements: (n) => n.classList.contains('no-print'),
    onclone: (_d, clone) => { clone.style.width = '780px'; clone.classList.add('gp-noscale'); },
  });
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const ratio = Math.min(190 / canvas.width, 277 / canvas.height);
  const w = canvas.width * ratio;
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', (210 - w) / 2, 10, w, canvas.height * ratio);
  pdf.save(fileName);
}

/** One A4 portrait page per element, saved as one PDF. Works on iPhone, where printing a temporary layout does not. */
export async function downloadA4Pages(pages: HTMLElement[], fileName: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  for (let i = 0; i < pages.length; i += 1) {
    const canvas = await html2canvas(pages[i], {
      scale: 1.6,
      backgroundColor: '#ffffff',
      windowWidth: 1100,
      ignoreElements: (n) => n.classList.contains('no-print'),
    });
    const ratio = Math.min(190 / canvas.width, 277 / canvas.height);
    const w = canvas.width * ratio;
    if (i) pdf.addPage();
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (210 - w) / 2, 10, w, canvas.height * ratio);
    canvas.width = canvas.height = 0; // free memory on phones
  }
  pdf.save(fileName);
}
