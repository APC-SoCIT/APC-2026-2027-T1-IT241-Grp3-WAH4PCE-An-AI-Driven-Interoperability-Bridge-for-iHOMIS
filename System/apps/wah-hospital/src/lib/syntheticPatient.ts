/**
 * Synthetic patient generator for the "Auto-fill Sample" buttons.
 *
 * IDENTICAL COPY lives in apps/ihomis/src/lib and apps/wah-hospital/src/lib (each app is built on its
 * own in Docker, so they cannot import from a shared package). Edit one, then copy it over the other.
 *
 * Everything here is made up from name/place pools: no real patient data. Two things are deliberately
 * kept recognisably fake:
 *   - PhilHealth numbers start with "99" (see makePhilhealth).
 *   - Mobile numbers use a fixed "000" middle block (see makePhone).
 * Every value respects the field limits in database/mongodb/schema.mjs (patient_name <= 200,
 * philhealth_no <= 30, sex 1 char, gender <= 10, diagnosis_code <= 20, priority <= 20).
 */

export type Rand = () => number;
export type Sex = 'M' | 'F';
export type Severity = 'routine' | 'urgent' | 'emergency';

export interface SyntheticPatient {
  given: string;
  middle: string;
  family: string;
  suffix: string;
  sex: Sex;
  age: number;
  /** YYYY-MM-DD, never in the future. */
  dob: string;
  /** S = single, M = married, W = widowed. */
  civil: 'S' | 'M' | 'W';
  /** XXXX-XXXX-XXXX, unique per page session. */
  philhealth: string;
  /** 09XX-000-XXXX */
  phone: string;
  street: string;
  barangay: string;
  city: string;
  province: string;
  zip: string;
  vitals: {
    bpSys: string; bpDia: string; hr: string; temp: string;
    rr: string; spo2: string; weight: string; height: string;
  };
  dx: {
    code: string; desc: string; complaint: string; note: string; referral: string; severity: Severity;
  };
  physician: { name: string; license: string };
}

// ─── helpers ────────────────────────────────────────────────────────────────

const pick = <T,>(r: Rand, list: readonly T[]): T => list[Math.floor(r() * list.length)];
const int = (r: Rand, min: number, max: number) => Math.floor(r() * (max - min + 1)) + min;
const between = (r: Rand, [min, max]: readonly [number, number]) => min + r() * (max - min);
const digits = (r: Rand, n: number) => Array.from({ length: n }, () => int(r, 0, 9)).join('');
const chance = (r: Rand, p: number) => r() < p;

function weighted<T extends string>(r: Rand, weights: Readonly<Record<T, number>>): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let roll = r() * total;
  for (const [key, w] of entries) {
    roll -= w;
    if (roll < 0) return key;
  }
  return entries[entries.length - 1][0];
}

// ─── name & place pools ─────────────────────────────────────────────────────

const FEMALE_GIVEN = [
  'Maria', 'Ana', 'Elena', 'Carmen', 'Luz', 'Rosario', 'Josefina', 'Cristina', 'Angelica', 'Jasmine',
  'Kristine', 'Mary Grace', 'Rose Ann', 'Teresita', 'Lourdes', 'Divina', 'Remedios', 'Marites', 'Gloria',
  'Imelda', 'Corazon', 'Leonora', 'Aileen', 'Bernadette', 'Catherine', 'Danica', 'Erika', 'Fatima',
  'Gemma', 'Hazel', 'Irene', 'Joanna', 'Karen', 'Liza', 'Mylene', 'Nenita', 'Pamela', 'Rhea', 'Sheila',
  'Trisha', 'Vilma', 'Wilma', 'Yolanda', 'Zenaida', 'Beatriz', 'Dolores', 'Felicidad', 'Natividad',
] as const;

const MALE_GIVEN = [
  'Juan', 'Jose', 'Pedro', 'Antonio', 'Ramon', 'Carlos', 'Miguel', 'Eduardo', 'Rodrigo', 'Roberto',
  'Ricardo', 'Fernando', 'Arnel', 'Jericho', 'John Paul', 'Mark Anthony', 'Joshua', 'Christian', 'Rey',
  'Danilo', 'Edgardo', 'Felipe', 'Gerardo', 'Herminio', 'Ismael', 'Jaime', 'Kenneth', 'Leandro',
  'Manuel', 'Noel', 'Oscar', 'Patrick', 'Renato', 'Salvador', 'Teodoro', 'Victor', 'Wilfredo',
  'Alfredo', 'Benjamin', 'Cesar', 'Dennis', 'Emmanuel', 'Francisco', 'Gilbert', 'Henry', 'Ernesto',
  'Rolando', 'Alvin', 'Jun', 'Nestor',
] as const;

const SURNAMES = [
  'Santos', 'Reyes', 'Cruz', 'Bautista', 'Ocampo', 'Garcia', 'Mendoza', 'Torres', 'Tomas', 'Andrada',
  'Castillo', 'Flores', 'Villanueva', 'Ramos', 'Aquino', 'Dizon', 'Navarro', 'Salazar', 'Pascual',
  'Mercado', 'Soriano', 'De Leon', 'Dela Cruz', 'Del Rosario', 'San Juan', 'Lopez', 'Hernandez',
  'Gonzales', 'Domingo', 'Manalo', 'Padilla', 'Valdez', 'Enriquez', 'Macaraeg', 'Panganiban', 'Quizon',
  'Rivera', 'Tolentino', 'Agustin', 'Evangelista', 'Cabrera', 'Lim', 'Tan', 'Sy', 'Fernandez', 'Alcantara',
  'Gomez', 'Perez', 'Mercader', 'Concepcion', 'Magno', 'Lacsamana', 'Dimaculangan', 'Pangilinan',
  'Bernardo', 'Villareal', 'Estrada', 'Javier', 'Robles', 'Zamora',
] as const;

/** [city, province, zip]. One zip per city keeps every row correct. */
const PLACES = [
  ['Makati City', 'Metro Manila', '1200'], ['Quezon City', 'Metro Manila', '1100'],
  ['Manila', 'Metro Manila', '1000'], ['Pasig City', 'Metro Manila', '1600'],
  ['Taguig City', 'Metro Manila', '1630'], ['Mandaluyong City', 'Metro Manila', '1550'],
  ['Caloocan City', 'Metro Manila', '1400'], ['Cebu City', 'Cebu', '6000'],
  ['Davao City', 'Davao del Sur', '8000'], ['Baguio City', 'Benguet', '2600'],
  ['Iloilo City', 'Iloilo', '5000'], ['Cagayan de Oro City', 'Misamis Oriental', '9000'],
  ['Zamboanga City', 'Zamboanga del Sur', '7000'], ['Bacolod City', 'Negros Occidental', '6100'],
  ['Angeles City', 'Pampanga', '2009'], ['Tacloban City', 'Leyte', '6500'],
  ['Legazpi City', 'Albay', '4500'], ['Naga City', 'Camarines Sur', '4400'],
  ['Dagupan City', 'Pangasinan', '2400'], ['General Santos City', 'South Cotabato', '9500'],
  ['Antipolo City', 'Rizal', '1870'], ['Puerto Princesa City', 'Palawan', '5300'],
  ['Dumaguete City', 'Negros Oriental', '6200'], ['Lipa City', 'Batangas', '4217'],
] as const;

const STREETS = [
  'Rizal Street', 'Mabini Street', 'Bonifacio Avenue', 'Luna Street', 'Del Pilar Street', 'Quezon Avenue',
  'Roxas Boulevard', 'Aguinaldo Highway', 'Sampaguita Lane', 'Mango Avenue', 'Narra Street', 'Acacia Road',
  'Kalayaan Street', 'Katipunan Road', 'Magsaysay Avenue', 'Osmeña Street', 'Mahogany Street',
  'Ilang-Ilang Street', 'Sunflower Street', 'Jasmine Street',
] as const;

const BARANGAYS = [
  'Brgy. San Antonio', 'Brgy. Poblacion', 'Brgy. San Roque', 'Brgy. Sta. Cruz', 'Brgy. Bagong Silang',
  'Brgy. Maligaya', 'Brgy. Mabuhay', 'Brgy. San Isidro', 'Brgy. Sto. Niño', 'Brgy. Del Pilar',
  'Brgy. San Jose', 'Brgy. Lahug', 'Brgy. Balara', 'Brgy. Bagumbayan', 'Brgy. Pag-asa', 'Brgy. Magsaysay',
] as const;

const MOBILE_PREFIXES = [
  '0905', '0906', '0915', '0916', '0917', '0918', '0919', '0920', '0921', '0927', '0928', '0933',
  '0935', '0945', '0956', '0961', '0965', '0977', '0995', '0998', '0999',
] as const;

// ─── clinical catalogue ─────────────────────────────────────────────────────

type Range = readonly [number, number];

interface VitalOverrides { sys?: Range; dia?: Range; hr?: Range; temp?: Range; rr?: Range; spo2?: Range }

interface Profile {
  code: string;
  desc: string;
  age: Range;
  severity: Readonly<Partial<Record<Severity, number>>>;
  vitals?: VitalOverrides;
  /** "{d}" becomes a number of days. */
  complaints: readonly string[];
  notes: readonly string[];
  referral: string;
}

// Codes and descriptions follow WHO ICD-10, the same list the forms' ICD-10 field expects.
const PROFILES: readonly Profile[] = [
  { code: 'J18.9', desc: 'Pneumonia, unspecified', age: [1, 85], severity: { urgent: 5, routine: 3, emergency: 2 },
    vitals: { temp: [38.0, 39.6], hr: [90, 115], rr: [22, 30], spo2: [90, 95] },
    complaints: ['Productive cough and fever for {d} days', 'Difficulty of breathing with chest tightness for {d} days'],
    notes: ['Crackles heard on both lung bases', 'Chest x-ray requested; start empiric antibiotics'],
    referral: 'Pulmonology consult' },
  { code: 'J06.9', desc: 'Acute upper respiratory infection, unspecified', age: [1, 70], severity: { routine: 9, urgent: 1 },
    vitals: { temp: [37.4, 38.4] },
    complaints: ['Colds, sore throat and mild cough for {d} days', 'Nasal congestion and scratchy throat for {d} days'],
    notes: ['Advised fluids, rest and symptomatic treatment', 'No signs of respiratory distress'],
    referral: 'ENT consult' },
  { code: 'J20.9', desc: 'Acute bronchitis, unspecified', age: [5, 75], severity: { routine: 6, urgent: 4 },
    vitals: { temp: [37.2, 38.2], spo2: [94, 98] },
    complaints: ['Persistent cough with phlegm for {d} days', 'Cough worse at night with wheezing for {d} days'],
    notes: ['Mild wheeze on auscultation', 'Non-smoker; no prior chest disease'],
    referral: 'Pulmonology follow-up' },
  { code: 'J45.9', desc: 'Asthma, unspecified', age: [4, 60], severity: { urgent: 5, routine: 3, emergency: 2 },
    vitals: { rr: [20, 28], spo2: [91, 96], hr: [88, 110] },
    complaints: ['Wheezing and shortness of breath since this morning', 'Recurrent night cough and chest tightness for {d} days'],
    notes: ['Known asthmatic with poor inhaler compliance', 'Responded partially to nebulization'],
    referral: 'Pulmonology consult' },
  { code: 'J03.9', desc: 'Acute tonsillitis, unspecified', age: [4, 35], severity: { routine: 7, urgent: 3 },
    vitals: { temp: [37.8, 39.0] },
    complaints: ['Sore throat and painful swallowing for {d} days', 'Fever with swollen tonsils for {d} days'],
    notes: ['Tonsils enlarged with exudate', 'Throat culture not yet done'],
    referral: 'ENT consult' },
  { code: 'I10', desc: 'Essential (primary) hypertension', age: [35, 80], severity: { routine: 8, urgent: 2 },
    vitals: { sys: [140, 178], dia: [90, 108] },
    complaints: ['Elevated blood pressure during routine check-up', 'Occasional headache and dizziness for {d} days'],
    notes: ['On maintenance antihypertensive; advised low-salt diet', 'BP rechecked after 15 minutes of rest'],
    referral: 'Cardiology follow-up' },
  { code: 'I20.9', desc: 'Angina pectoris, unspecified', age: [45, 82], severity: { urgent: 6, emergency: 4 },
    vitals: { sys: [135, 165], dia: [85, 100], hr: [78, 100] },
    complaints: ['Chest pain radiating to the left arm', 'Chest tightness on exertion for {d} days'],
    notes: ['ECG requested; rule out acute coronary syndrome', 'Pain relieved partially by rest'],
    referral: 'Cardiology consult' },
  { code: 'I64', desc: 'Stroke, not specified as haemorrhage or infarction', age: [55, 85], severity: { emergency: 1 },
    vitals: { sys: [150, 195], dia: [90, 115], hr: [70, 100] },
    complaints: ['Sudden weakness of the right side of the body', 'Slurred speech and facial droop since this morning'],
    notes: ['Onset within the last few hours; CT scan requested', 'Blood pressure markedly elevated on arrival'],
    referral: 'Neurology consult' },
  { code: 'E11.9', desc: 'Type 2 diabetes mellitus without complications', age: [35, 80], severity: { routine: 9, urgent: 1 },
    vitals: { sys: [125, 150], dia: [78, 92] },
    complaints: ['Routine check-up for diabetes management', 'Occasional numbness in the toes'],
    notes: ['Fasting blood sugar and HbA1c requested', 'Counselled on diet and medication adherence'],
    referral: 'Endocrinology follow-up' },
  { code: 'E78.5', desc: 'Hyperlipidaemia, unspecified', age: [35, 75], severity: { routine: 1 },
    vitals: { sys: [120, 145], dia: [75, 92] },
    complaints: ['Follow-up of high cholesterol on laboratory results', 'Routine check-up with elevated lipid profile'],
    notes: ['Lipid profile repeated after 3 months of diet control', 'No chest pain or palpitations'],
    referral: 'Internal medicine follow-up' },
  { code: 'A90', desc: 'Dengue fever [classical dengue]', age: [5, 55], severity: { urgent: 6, emergency: 4 },
    vitals: { temp: [38.5, 40.0], hr: [95, 120], sys: [95, 112], dia: [60, 72] },
    complaints: ['High fever, body aches and fatigue for {d} days', 'Fever with headache and pain behind the eyes for {d} days'],
    notes: ['Platelet count monitoring; encourage oral fluids', 'Tourniquet test positive'],
    referral: 'Infectious disease consult' },
  { code: 'A01.0', desc: 'Typhoid fever', age: [6, 50], severity: { urgent: 1 },
    vitals: { temp: [38.5, 40.0], hr: [70, 95] },
    complaints: ['Step-ladder fever with abdominal discomfort for {d} days', 'Prolonged fever and loss of appetite for {d} days'],
    notes: ['Blood culture sent', 'Coated tongue and mild abdominal tenderness'],
    referral: 'Infectious disease consult' },
  { code: 'A16.9', desc: 'Respiratory tuberculosis, unspecified', age: [18, 70], severity: { urgent: 5, routine: 5 },
    vitals: { temp: [37.5, 38.4], spo2: [92, 96] },
    complaints: ['Cough for more than 2 weeks with night sweats', 'Weight loss and cough with occasional blood-streaked sputum'],
    notes: ['Sputum AFB and chest x-ray requested', 'Referred to TB-DOTS facility for evaluation'],
    referral: 'TB-DOTS evaluation' },
  { code: 'A09', desc: 'Diarrhoea and gastroenteritis of presumed infectious origin', age: [1, 70], severity: { urgent: 6, routine: 4 },
    vitals: { temp: [37.2, 38.6], hr: [88, 110] },
    complaints: ['Watery stools and vomiting for {d} days', 'Loose bowel movement with abdominal cramps for {d} days'],
    notes: ['Mild dehydration; oral rehydration started', 'No blood in stool'],
    referral: 'Gastroenterology consult' },
  { code: 'K29.7', desc: 'Gastritis, unspecified', age: [18, 70], severity: { routine: 9, urgent: 1 },
    complaints: ['Epigastric burning pain after meals for {d} days', 'Hyperacidity with nausea for {d} days'],
    notes: ['Advised to avoid spicy food and coffee', 'Started on acid suppression'],
    referral: 'Gastroenterology consult' },
  { code: 'R10.4', desc: 'Other and unspecified abdominal pain', age: [10, 70], severity: { urgent: 5, routine: 5 },
    vitals: { temp: [36.6, 38.0] },
    complaints: ['Abdominal pain and vomiting', 'Colicky abdominal pain for {d} days'],
    notes: ['Rule out appendicitis', 'Abdomen soft with localized tenderness'],
    referral: 'Surgery consult' },
  { code: 'K35.8', desc: 'Acute appendicitis, other and unspecified', age: [8, 45], severity: { emergency: 6, urgent: 4 },
    vitals: { temp: [37.6, 38.8], hr: [90, 112] },
    complaints: ['Sharp pain in the lower right abdomen since yesterday', 'Periumbilical pain that moved to the right lower quadrant'],
    notes: ['Rebound tenderness at McBurney point', 'Keep NPO; ultrasound requested'],
    referral: 'Surgery consult' },
  { code: 'N39.0', desc: 'Urinary tract infection, site not specified', age: [15, 80], severity: { routine: 6, urgent: 4 },
    vitals: { temp: [37.4, 38.8] },
    complaints: ['Painful urination and frequency for {d} days', 'Lower abdominal pain with foul-smelling urine'],
    notes: ['Urinalysis with pus cells', 'Advised increased water intake'],
    referral: 'Urology consult' },
  { code: 'N20.0', desc: 'Calculus of kidney', age: [25, 65], severity: { urgent: 8, emergency: 2 },
    vitals: { hr: [80, 105] },
    complaints: ['Severe flank pain radiating to the groin', 'Colicky back pain with blood in urine'],
    notes: ['KUB ultrasound requested', 'Pain controlled with analgesics'],
    referral: 'Urology consult' },
  { code: 'G43.9', desc: 'Migraine, unspecified', age: [15, 55], severity: { routine: 6, urgent: 4 },
    complaints: ['Severe throbbing headache and nausea', 'Recurrent one-sided headache with light sensitivity'],
    notes: ['Observation for migraine; no neurologic deficit', 'Triggers: lack of sleep and stress'],
    referral: 'Neurology consult' },
  { code: 'R51', desc: 'Headache', age: [12, 70], severity: { routine: 8, urgent: 2 },
    complaints: ['Headache on and off for {d} days', 'Persistent headache not relieved by paracetamol'],
    notes: ['No fever or neck stiffness', 'Advised to keep a headache diary'],
    referral: 'Neurology consult' },
  { code: 'M54.5', desc: 'Low back pain', age: [25, 70], severity: { routine: 9, urgent: 1 },
    complaints: ['Lower back pain after lifting heavy objects', 'Back pain for {d} days limiting movement'],
    notes: ['No leg weakness or numbness', 'Advised rest and physical therapy'],
    referral: 'Orthopedics consult' },
  { code: 'S51.8', desc: 'Open wound of other parts of forearm', age: [8, 65], severity: { urgent: 6, routine: 4 },
    complaints: ['Laceration on the right forearm', 'Cut on the left forearm from a sharp object'],
    notes: ['Needs suturing and tetanus toxoid', 'Wound cleaned and dressed'],
    referral: 'Wound care' },
  { code: 'S52.5', desc: 'Fracture of lower end of radius', age: [10, 80], severity: { urgent: 9, emergency: 1 },
    complaints: ['Wrist pain and swelling after a fall', 'Deformity of the wrist after a fall on an outstretched hand'],
    notes: ['X-ray shows distal radius fracture; splint applied', 'Neurovascular status intact'],
    referral: 'Orthopedics consult' },
  { code: 'L03.9', desc: 'Cellulitis, unspecified', age: [10, 75], severity: { urgent: 6, routine: 4 },
    vitals: { temp: [37.5, 38.8] },
    complaints: ['Red, warm and swollen skin on the leg for {d} days', 'Painful swelling of the forearm with redness'],
    notes: ['Area marked to monitor spread', 'Started on oral antibiotics'],
    referral: 'Dermatology consult' },
  { code: 'L50.9', desc: 'Urticaria, unspecified', age: [3, 60], severity: { routine: 7, urgent: 3 },
    complaints: ['Itchy red welts on the arms and chest', 'Skin rash after eating seafood'],
    notes: ['No difficulty of breathing or lip swelling', 'Antihistamine given'],
    referral: 'Allergy consult' },
  { code: 'H10.9', desc: 'Conjunctivitis, unspecified', age: [2, 60], severity: { routine: 1 },
    complaints: ['Red, watery eyes with discharge for {d} days', 'Itchy and swollen eyelids with redness'],
    notes: ['Visual acuity not affected', 'Advised hand hygiene and no eye rubbing'],
    referral: 'Ophthalmology consult' },
  { code: 'D50.9', desc: 'Iron deficiency anaemia, unspecified', age: [15, 60], severity: { routine: 8, urgent: 2 },
    vitals: { hr: [85, 105] },
    complaints: ['Easy fatigue and pallor for several weeks', 'Dizziness and weakness for {d} days'],
    notes: ['CBC shows low haemoglobin', 'Started on iron supplementation'],
    referral: 'Hematology consult' },
  { code: 'R50.9', desc: 'Fever, unspecified', age: [1, 70], severity: { urgent: 6, routine: 4 },
    vitals: { temp: [38.0, 39.4] },
    complaints: ['Fever with chills for {d} days', 'Intermittent fever and body malaise for {d} days'],
    notes: ['No localizing signs; CBC and urinalysis requested', 'Advised fluids and monitoring of temperature'],
    referral: 'Internal medicine consult' },
  { code: 'B34.9', desc: 'Viral infection, unspecified', age: [1, 60], severity: { routine: 8, urgent: 2 },
    vitals: { temp: [37.5, 38.6] },
    complaints: ['Fever, body aches and runny nose for {d} days', 'Malaise and low-grade fever for {d} days'],
    notes: ['Supportive care advised', 'Return if symptoms worsen after 3 days'],
    referral: 'Internal medicine consult' },
];

export const DIAGNOSIS_PROFILE_COUNT = PROFILES.length;

// ─── generators ─────────────────────────────────────────────────────────────

/** Numbers handed out during this page session, so two clicks can never produce the same one. */
const issuedPhilhealth = new Set<string>();

/**
 * PhilHealth numbers are 12 digits. The forms use XXXX-XXXX-XXXX, so this does too. The leading "99"
 * marks a number as made up; the other 10 digits are random (about 10^10 possibilities).
 */
function makePhilhealth(r: Rand): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const d = `99${digits(r, 10)}`;
    const formatted = `${d.slice(0, 4)}-${d.slice(4, 8)}-${d.slice(8, 12)}`;
    if (!issuedPhilhealth.has(formatted)) {
      issuedPhilhealth.add(formatted);
      return formatted;
    }
  }
  // 50 collisions in a row is practically impossible; fail loudly rather than reuse a number.
  throw new Error('Could not generate a unique PhilHealth number');
}

const makePhone = (r: Rand) => `${pick(r, MOBILE_PREFIXES)}-000-${digits(r, 4)}`;

function makeDob(r: Rand, age: number, now: Date): string {
  // Whole years back from today, then up to a year further back so the birthday lands anywhere in the year.
  const base = Date.UTC(now.getUTCFullYear() - age, now.getUTCMonth(), now.getUTCDate());
  const d = new Date(base - int(r, 0, 364) * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function makeVitals(r: Rand, age: number, sex: Sex, o: VitalOverrides = {}): SyntheticPatient['vitals'] {
  const child = age < 12;
  const sys = Math.round(between(r, o.sys ?? (child ? [92, 110] : [105, 128])));
  const dia = Math.min(Math.round(between(r, o.dia ?? (child ? [58, 70] : [66, 82]))), sys - 25);
  const hr = Math.round(between(r, o.hr ?? (child ? [80, 110] : [62, 92])));
  const rr = Math.round(between(r, o.rr ?? (child ? [20, 28] : [14, 20])));
  const spo2 = Math.round(between(r, o.spo2 ?? [96, 100]));
  const temp = between(r, o.temp ?? [36.2, 37.2]).toFixed(1);

  // Height follows a simple growth curve until adulthood; weight comes from a plausible BMI.
  const adultMean = sex === 'M' ? 168 : 156;
  const growth = 75 + 6.2 * Math.min(age, 15);
  const height = Math.round(Math.min(growth, adultMean) + between(r, [-6, 6]));
  const bmi = child ? between(r, [14, 19]) : between(r, [18, 30]);
  const weight = Math.round(bmi * (height / 100) ** 2);

  return {
    bpSys: String(sys), bpDia: String(dia), hr: String(hr), temp, rr: String(rr),
    spo2: String(spo2), weight: String(weight), height: String(height),
  };
}

function makeCivil(r: Rand, age: number): SyntheticPatient['civil'] {
  if (age < 20) return 'S';
  if (age < 45) return weighted(r, { S: 4, M: 6 });
  return weighted(r, { S: 1, M: 7, W: 2 });
}

function makeSuffix(r: Rand, sex: Sex, age: number): string {
  if (sex !== 'M' || !chance(r, 0.08)) return '';
  return age >= 50 ? pick(r, ['Sr.', 'III']) : pick(r, ['Jr.', 'III']);
}

function makePhysician(r: Rand): SyntheticPatient['physician'] {
  const given = pick(r, chance(r, 0.5) ? FEMALE_GIVEN : MALE_GIVEN);
  return { name: `Dr. ${given} ${pick(r, SURNAMES)}`, license: `PRC-${digits(r, 7)}` };
}

/**
 * Builds one internally consistent, fully synthetic patient: the diagnosis decides the age band,
 * severity and vital-sign ranges, so a "Stroke" patient is never a toddler with a normal blood pressure.
 */
export function generateSyntheticPatient(rand: Rand = Math.random, now: Date = new Date()): SyntheticPatient {
  const profile = pick(rand, PROFILES);
  const sex: Sex = chance(rand, 0.5) ? 'M' : 'F';
  const age = int(rand, profile.age[0], profile.age[1]);

  const given = pick(rand, sex === 'M' ? MALE_GIVEN : FEMALE_GIVEN);
  const family = pick(rand, SURNAMES);
  let middle = pick(rand, SURNAMES);
  while (middle === family) middle = pick(rand, SURNAMES);

  const [city, province, zip] = pick(rand, PLACES);
  const severity = weighted(rand, profile.severity as Readonly<Record<Severity, number>>);
  const days = String(int(rand, 2, 6));

  return {
    given, middle, family, suffix: makeSuffix(rand, sex, age),
    sex, age, dob: makeDob(rand, age, now), civil: makeCivil(rand, age),
    philhealth: makePhilhealth(rand), phone: makePhone(rand),
    street: `${int(rand, 1, 999)} ${pick(rand, STREETS)}`, barangay: pick(rand, BARANGAYS), city, province, zip,
    vitals: makeVitals(rand, age, sex, profile.vitals),
    dx: {
      code: profile.code, desc: profile.desc, severity, referral: profile.referral,
      complaint: pick(rand, profile.complaints).replace('{d}', days),
      note: pick(rand, profile.notes),
    },
    physician: makePhysician(rand),
  };
}
