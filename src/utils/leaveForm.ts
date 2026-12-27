// Civil Service Form No. 6 (Application for Leave), one A4 page.
export const LEAVE_TYPES = [
  ['wellness', 'Wellness Leave', ''],
  ['vacation', 'Vacation Leave', 'Sec. 51, Rule XVI, Omnibus Rules Implementing E.O. No. 292'],
  ['forced', 'Mandatory/Forced Leave', 'Sec. 25, Rule XVI, Omnibus Rules Implementing E.O. No. 292'],
  ['sick', 'Sick Leave', 'Sec. 43, Rule XVI, Omnibus Rules Implementing E.O. No. 292'],
  ['maternity', 'Maternity Leave', 'R.A. No. 11210 / IRR issued by CSC, DOLE and SSS'],
  ['paternity', 'Paternity Leave', 'R.A. No. 8187 / CSC MC No. 71, s. 1998, as amended'],
  ['privilege', 'Special Privilege Leave', 'Sec. 21, Rule XVI, Omnibus Rules Implementing E.O. No. 292'],
  ['solo', 'Solo Parent Leave', 'RA No. 8972 / CSC MC No. 8, s. 2004'],
  ['study', 'Study Leave', 'Sec. 68, Rule XVI, Omnibus Rules Implementing E.O. No. 292'],
  ['vawc', '10-Day VAWC Leave', 'RA No. 9262 / CSC MC No. 15, s. 2005'],
  ['rehab', 'Rehabilitation Privilege', 'Sec. 55, Rule XVI, Omnibus Rules Implementing E.O. No. 292'],
  ['women', 'Special Leave Benefits for Women', 'RA No. 9710 / CSC MC No. 25, s. 2010'],
  ['calamity', 'Special Emergency (Calamity) Leave', 'CSC MC No. 2, s. 2012, as amended'],
  ['adoption', 'Adoption Leave', 'R.A. No. 8552'],
  ['others', 'Others', ''],
] as const;

export const leaveLabel = (type: string, other?: string) =>
  type === 'others' && other ? other : LEAVE_TYPES.find((t) => t[0] === type)?.[1] ?? type;

export const DETAIL_CHOICES = [
  ['', 'None'],
  ['ph', 'Within the Philippines'],
  ['abroad', 'Abroad'],
  ['hospital', 'In Hospital'],
  ['outpatient', 'Out Patient'],
  ['women', 'Special Leave Benefits for Women'],
  ['masters', "Completion of Master's Degree"],
  ['bar', 'BAR/Board Examination Review'],
  ['monetization', 'Monetization of Leave Credits'],
  ['terminal', 'Terminal Leave'],
] as const;

export interface LeaveFormData {
  last: string; first: string; middle: string;
  filed: string; position: string; salary: string;
  type: string; otherType: string;
  others?: string; // text printed beside "Others"
  detail: string; detailText: string;
  days: number; dates: string;
  commutation: boolean;
  logoUrl: string;
  // Internal school routing printed under the official form
  routing?: { label: string; name: string; date: string }[];
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function leaveFormHtml(d: LeaveFormData): string {
  const box = (on: boolean) => `<i class="box">${on ? '✓' : ''}</i>`;
  const line = (v: string, w = 34) => `<u style="min-width:${w}mm">${esc(v) || '&nbsp;'}</u>`;
  const det = (key: string, text: string, fill = false) =>
    `<div class="row sub">${box(d.detail === key)}<span>${text} ${fill ? line(d.detail === key ? d.detailText : '') : ''}</span></div>`;
  const types = LEAVE_TYPES.filter((t) => t[0] !== 'wellness' && t[0] !== 'others')
    .map(([k, name, law]) => `<div class="row">${box(d.type === k)}<span>${name} <small>(${law})</small></span></div>`)
    .join('');
  const others = d.others ?? (d.type === 'wellness' || d.type === 'others' ? leaveLabel(d.type, d.otherType) : '');
  const routing = d.routing?.length
    ? `<div class="routing">${d.routing
        .map((r) => `<div><span>${esc(r.label)}:</span><b>${esc(r.name) || '&nbsp;'}</b><small>${esc(r.date) || 'Signature over printed name / date'}</small></div>`)
        .join('')}</div>`
    : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Application for Leave - ${esc(d.last)}</title><style>
@page{size:A4 portrait;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{font:8.6pt Arial,Helvetica,sans-serif;color:#000;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:210mm;height:296mm;padding:8mm 11mm;overflow:hidden}
small{font-size:6.6pt}
.top{display:flex;justify-content:space-between;font-size:7pt;font-style:italic;font-weight:bold}
.head{position:relative;text-align:center;min-height:27mm}
.head img{position:absolute;left:1mm;top:0;width:24mm;height:24mm}
.stamp{position:absolute;right:0;top:1mm;width:27mm;border:1px dashed #888;font-size:6.5pt;font-weight:bold;padding:1mm}
h1{text-align:center;font-size:15pt;margin:0 0 1.5mm}
.frame{border:1px solid #000}
.sec{display:grid;border-bottom:1px solid #000}
.sec:last-child{border-bottom:0}
.two{grid-template-columns:55% 45%}
.sec>div{padding:1.2mm 2mm}
.two>div+div{border-left:1px solid #000}
.title{text-align:center;font-weight:bold;font-size:9.5pt;padding:.8mm;border-bottom:1px solid #000}
.row{display:flex;gap:2mm;align-items:center;min-height:4.7mm}
.sub{padding-left:3mm}
.box{flex:none;width:3.4mm;height:3.4mm;border:1px solid #000;font:bold 9pt/3.1mm Arial;text-align:center;font-style:normal}
u{display:inline-block;text-decoration:none;border-bottom:1px solid #000;padding:0 1mm;font-weight:bold}
em{display:block;margin:.4mm 0}
.center{text-align:center}
.sign{margin:1mm auto 0;width:66mm;border-top:1px solid #000;text-align:center}
.name{text-align:center;font-weight:bold;font-size:9.5pt}
table{margin:1mm auto;border-collapse:collapse;width:72mm}
td{border:1px solid #000;text-align:center;height:5.6mm;font-size:7.5pt}
.routing{display:grid;grid-template-columns:1fr 1fr 1fr;gap:5mm;margin-top:2.5mm;text-align:center}
.routing span{display:block;text-align:left;font-size:7.5pt}
.routing b{display:block;margin-top:4mm;border-bottom:1px solid #000}
</style></head><body><div class="page">
<div class="top"><div>Civil Service Form No. 6<br>Revised 2020</div><div style="font-style:normal;font-size:9pt">ANNEX A</div></div>
<div class="head"><img src="${esc(d.logoUrl)}" alt="">
<div class="stamp">Stamp of Date of Receipt</div>
<b>Republic of the Philippines</b><br>
<b style="font-size:12.5pt"><i>DEPARTMENT OF EDUCATION</i></b><br>
<b style="font-size:14.5pt"><i>Division of Cagayan de Oro City</i></b><br>
<b style="font-size:7pt"><i>Fr. William Masterson Avenue, Upper Balulang, Cagayan de Oro City</i></b></div>
<h1>APPLICATION FOR LEAVE</h1>
<div class="frame">
<div class="sec" style="grid-template-columns:36% 64%"><div>1. OFFICE/DEPARTMENT<br><b>DEPED-CDO/LAPASAN NHS</b></div>
<div>2. NAME:<div style="display:grid;grid-template-columns:1fr 1fr 1fr;text-align:center"><span>(Last)<br><b>${esc(d.last)}</b></span><span>(First)<br><b>${esc(d.first)}</b></span><span>(Middle)<br><b>${esc(d.middle)}</b></span></div></div></div>
<div class="sec"><div>3. DATE OF FILING: ${line(d.filed, 28)} &nbsp; 4. POSITION: ${line(d.position, 34)} &nbsp; 5. SALARY: ${line(d.salary, 24)}</div></div>
<div class="title">6. DETAILS OF APPLICATION</div>
<div class="sec two"><div>6A. TYPE OF LEAVE TO BE AVAILED OF:<div style="margin-top:1mm">${types}</div><div style="margin-top:3mm"><i>Others:</i> ${line(others, 60)}</div></div>
<div>6B. DETAILS OF LEAVE:
<em>In case of Vacation/Special Privilege Leave:</em>${det('ph', 'Within the Philippines', true)}${det('abroad', 'Abroad (Specify)', true)}
<em>In case of Sick Leave:</em>${det('hospital', 'In Hospital (Specify Illness)', true)}${det('outpatient', 'Out Patient (Specify Illness)', true)}
<em>In case of Special Leave Benefits for Women:</em><div class="sub">(Specify Illness) ${line(d.detail === 'women' ? d.detailText : '', 45)}</div>
<em>In case of Study Leave:</em>${det('masters', "Completion of Master's Degree")}${det('bar', 'BAR/Board Examination Review')}
<em>Other purpose:</em>${det('monetization', 'Monetization of Leave Credits')}${det('terminal', 'Terminal Leave')}</div></div>
<div class="sec two"><div>6C. NUMBER OF WORKING DAYS APPLIED FOR<br>${line(`${d.days} day${d.days === 1 ? '' : 's'}`, 55)}<br><br>INCLUSIVE DATES<br><b>${esc(d.dates)}</b></div>
<div>6D. COMMUTATION<div class="row">${box(!d.commutation)}<span>Not Requested</span></div><div class="row">${box(d.commutation)}<span>Requested</span></div><div class="sign" style="margin-top:8mm">(Signature of Applicant)</div></div></div>
<div class="title">7. DETAILS OF ACTION ON APPLICATION</div>
<div class="sec two"><div>7A. CERTIFICATION OF LEAVE CREDITS<div class="center">As of ______________________</div>
<table><tr><td></td><td>Vacation Leave</td><td>Sick Leave</td></tr><tr><td><i>Total Earned</i></td><td></td><td></td></tr><tr><td><i>Less this application</i></td><td></td><td></td></tr><tr><td><i>Balance</i></td><td></td><td></td></tr></table>
<div class="name" style="margin-top:5mm">ANGELA VINCENT T. CORRALES</div><div class="center">Administrative Officer IV- HRMO II</div><div class="sign">(Authorized Officer)</div></div>
<div>7B. RECOMMENDATION<div class="row">${box(false)}<span>For approval</span></div><div class="row">${box(false)}<span>For disapproval due to ______________________</span></div>
<div class="center" style="line-height:5mm">_________________________________________<br>_________________________________________<br>_________________________________________</div>
<div class="name" style="margin-top:6mm">FERDINAND L. VINCO JR.</div><div class="sign">School Principal I</div></div></div>
<div class="sec two"><div>7C. APPROVED FOR:<br>_______ days with pay<br>_______ days without pay</div><div style="border-left:0">7D. DISAPPROVED DUE TO:<br>______________________________________<br>others (Specify) ___________________________</div></div>
<div class="center" style="padding:2.5mm 0 1.5mm"><div class="name">AUDIE S. BORRES</div><b>ASSISTANT SCHOOLS DIVISION SUPERINTENDENT</b><div class="sign" style="margin-top:4mm">(Authorized Official)</div></div>
</div>${routing}
</div></body></html>`;
}
