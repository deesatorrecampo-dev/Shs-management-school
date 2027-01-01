import type { GradeWeights } from '../types/school';

// From the official DepEd SHS ECR, HELPER sheet. Key: "WW,PT,EX,terms".
const TABLE: Record<string, string> = {"20,50,30,3": "Effective Communication|General Mathematics|General Science|Life and Career Skills|Mabisang Komunikasyon|Pag-aaral ng Kasaysayan at Lipunang Pilipino", "20,60,20,1": "Art Criticism and Creative Markets|Citizenship and Civic Engagement|Contemporary Literature 1|Contemporary Literature 2|Creative Composition 1|Creative Composition 2|Creative Industries - Applied and Traditional Arts|Creative Industries - Dance|Creative Industries - Literary Arts|Creative Industries - Media Arts|Creative Industries - Music|Creative Industries - Theater Arts|Creative Industries - Visual Arts|Filipino 1 (Wika at Komunikasyon sa Akademikong Filipino)|Filipino 2 (Filipino sa Isports)|Filipino 2 (Filipino sa Larang Teknikal-Propesyonal)|Filipino 2 (Filipino sa Sining at Disenyo)|Filipino Identity Through the Arts|Introduction to the Philosophy of the Human Person|Leadership and Management in the Arts|Malikhaing Pagsulat|Performance Criticism and Creative Markets|Philippine Governance (Philippine Politics and Governance)|Social Sciences (Theory and Practice)|Exercise and Sports Programming|First Aid|Fundamentals of Basic Life Support|Human Movement 1 (Basic Anatomy in Sports and Exercise)|Human Movement 2 (Motor Skills Development)|Physical Education 1 (Fitness and Recreation)|Physical Education 2 (Sports and Dance)|Sports Activity Management|Sports Coaching|Sports Officiating", "15,70,15,1": "Creative Production and Presentation|Arts Apprenticeship – Dance|Arts Apprenticeship - Literary Arts|Arts Apprenticeship - Media Arts|Arts Apprenticeship – Music|Arts Apprenticeship – Theater Arts|Arts Apprenticeship – Traditional Cultural Expressions|Arts Apprenticeship – Visual Arts|Field Exposure (Off Campus)|In-Campus Field Exposure for Sports", "20,50,30,1": "Business 1 (Basic Accounting)|Business 2 (Business Finance and Income Taxation)|Contemporary Marketing|Entrepreneurship|Introduction to Organization and Management|Business 3 (Business Economics)|Advanced Mathematics|Basic Calculus|Biology 1|Biology 2|Biology 3|Chemistry 1|Chemistry 2|Chemistry 3|Earth and Space Science 1|Earth and Space Science 2|Earth and Space Science 3|Empowerment Technologies|Finite Mathematics 1|Finite Mathematics 2|Physics 1|Physics 2|Physics 3|Pre-Calculus|Biology 4|Chemistry 4|Conceptual Biology and Earth and Space Science|Conceptual Physics and Chemistry in Daily Life|Database Management|Earth and Space Science 4|Fundamentals of Data Analytics|Physics 4", "40,60,0,1": "Design and Innovation|Research 1|Research 2", "20,80,0,1": "Work Immersion for Academic Track|Work Immersion for Tech-Pro Track (320 hours)|Work Immersion for Tech-Pro Track (540 hours) - 1 Term|Work Immersion for Tech-Pro Track (640 hours) - 1 Term", "15,65,20,3": "Aesthetic Services (Beauty Care)|Caregiving (Adult Care)|Caregiving (Child Care)|Hairdressing Services|Agricultural Crops Production|Agro-entrepreneurship|Aquaculture|Fish Capture Operation|Food Processing|Organic Agriculture Production|Poultry Production (Chicken)|Ruminants Production|Swine Production|Garments Artisanry|Handicrafts: Weaving|Driving and Automotive Servicing|Motorcycle and Small Engine Servicing|Carpentry|Construction Operation|Manual Metal Arc Welding|Technical Drafting|Animation|Illustration|Visual Graphic Design|Bakery Operations|Events Management Services|Food and Beverage Operation|Hotel Operations (Front Office Services)|Hotel Operations (Housekeeping Services)|Kitchen Operations|Tourism Services|Broadband Installation|Computer Programming (.Net Technology)|Computer Programming (Java)|Computer Programming (Oracle Database)|Computer Systems Servicing|Contact Center Services|Domestic Refrigeration and Air-Conditioning Servicing|Electrical Installation and Maintenance|Electronic Products Assembly and Servicing|Photovoltaic Systems Installation|Marine Engineering at the Support Level|Marine Transportation at the Support Level|Ships Catering Services", "15,65,20,1": "Automotive Servicing (Electrical Repair)|Automotive Servicing (Engine and Chassis Repairs)|Commercial Air-Conditioning Installation and Servicing|Mechatronics", "20,80,0,2": "Work Immersion for Tech-Pro Track (540 hours) - 2 Terms|Work Immersion for Tech-Pro Track (640 hours) - 2 Terms"};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function officialSubject(title: string): { weights: GradeWeights; terms: number } | null {
  for (const [key, titles] of Object.entries(TABLE)) {
    if (titles.split('|').some((t) => norm(t) === norm(title))) {
      const [WW, PT, QA, terms] = key.split(',').map(Number);
      return { weights: { WW, PT, QA }, terms };
    }
  }
  return null;
}

/** Every subject title on the official ECR list, for pick lists. */
export const officialTitles = (): string[] => Object.values(TABLE).flatMap((t) => t.split('|'));

const CORE = ['Effective Communication', 'Mabisang Komunikasyon', 'General Mathematics', 'General Science', 'Life and Career Skills', 'Pag-aaral ng Kasaysayan at Lipunang Pilipino'];

export const CATALOG_GROUPS = ['Core (Grade 11)', 'Academic electives', 'TechPro electives', 'Work Immersion'] as const;

/** The official list split into groups for one-click loading into Subjects Creation. */
export const officialCatalog = (group: (typeof CATALOG_GROUPS)[number]) => officialTitles().filter((title) => {
  const { weights } = officialSubject(title)!;
  const found = CORE.includes(title) ? CATALOG_GROUPS[0] : weights.WW === 15 && weights.PT === 65 ? CATALOG_GROUPS[2] : weights.PT === 80 ? CATALOG_GROUPS[3] : CATALOG_GROUPS[1];
  return found === group;
});
