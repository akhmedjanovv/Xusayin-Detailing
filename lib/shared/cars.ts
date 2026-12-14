// O'zbekistonda ommabop avtomobillar va ularning taxminiy turi (mijozga yordam uchun)
import type { CarClassKey } from './types';

type M = [string, CarClassKey];

const MODELS: M[] = [
  // Chevrolet / Ravon / Daewoo
  ['Chevrolet Cobalt', 'sedan'], ['Chevrolet Gentra', 'sedan'], ['Chevrolet Nexia 3', 'sedan'],
  ['Chevrolet Lacetti', 'sedan'], ['Chevrolet Spark', 'sedan'], ['Chevrolet Malibu', 'sedan'],
  ['Chevrolet Malibu 2', 'sedan'], ['Chevrolet Onix', 'sedan'], ['Chevrolet Monza', 'sedan'],
  ['Chevrolet Tracker', 'crossover'], ['Chevrolet Tracker 2', 'crossover'], ['Chevrolet Equinox', 'crossover'],
  ['Chevrolet Captiva', 'crossover'], ['Chevrolet Trailblazer', 'crossover'], ['Chevrolet Traverse', 'suv'],
  ['Chevrolet Tahoe', 'suv'], ['Chevrolet Damas', 'minivan'], ['Chevrolet Orlando', 'minivan'],
  ['Daewoo Nexia', 'sedan'], ['Daewoo Matiz', 'sedan'], ['Ravon R2', 'sedan'], ['Ravon R4', 'sedan'],
  // BYD
  ['BYD Chazor', 'sedan'], ['BYD Han', 'sedan'], ['BYD Seal', 'sedan'], ['BYD Qin Plus', 'sedan'],
  ['BYD Destroyer 05', 'sedan'], ['BYD Seagull', 'sedan'], ['BYD Song Plus', 'crossover'],
  ['BYD Song Pro', 'crossover'], ['BYD Yuan Plus', 'crossover'], ['BYD Tang', 'suv'], ['BYD Sealion 7', 'crossover'],
  // Xitoy brendlari
  ['Chery Tiggo 4 Pro', 'crossover'], ['Chery Tiggo 7 Pro', 'crossover'], ['Chery Tiggo 8 Pro', 'crossover'],
  ['Chery Arrizo 8', 'sedan'], ['Haval Jolion', 'crossover'], ['Haval H6', 'crossover'], ['Haval Dargo', 'crossover'],
  ['Haval H9', 'suv'], ['Tank 300', 'suv'], ['Tank 500', 'suv'], ['Geely Coolray', 'crossover'],
  ['Geely Monjaro', 'crossover'], ['Geely Tugella', 'crossover'], ['Geely Emgrand', 'sedan'],
  ['Changan CS55 Plus', 'crossover'], ['Changan UNI-K', 'crossover'], ['Changan Eado', 'sedan'],
  ['Li Auto L7', 'crossover'], ['Li Auto L9', 'suv'], ['Zeekr 001', 'sedan'], ['Zeekr 7X', 'crossover'],
  ['Voyah Free', 'crossover'], ['Hongqi H5', 'sedan'], ['Hongqi HS5', 'crossover'], ['Jetour Dashing', 'crossover'],
  ['Exeed RX', 'crossover'], ['Leapmotor C11', 'crossover'], ['Tesla Model 3', 'sedan'], ['Tesla Model Y', 'crossover'],
  // Koreya
  ['Kia K5', 'sedan'], ['Kia K8', 'sedan'], ['Kia Cerato', 'sedan'], ['Kia Sportage', 'crossover'],
  ['Kia Seltos', 'crossover'], ['Kia Sorento', 'crossover'], ['Kia Mohave', 'suv'], ['Kia Carnival', 'minivan'],
  ['Hyundai Sonata', 'sedan'], ['Hyundai Elantra', 'sedan'], ['Hyundai Accent', 'sedan'], ['Hyundai Creta', 'crossover'],
  ['Hyundai Tucson', 'crossover'], ['Hyundai Santa Fe', 'crossover'], ['Hyundai Palisade', 'suv'], ['Hyundai Staria', 'minivan'],
  // Yaponiya
  ['Toyota Camry', 'sedan'], ['Toyota Corolla', 'sedan'], ['Toyota RAV4', 'crossover'], ['Toyota Highlander', 'crossover'],
  ['Toyota Land Cruiser 300', 'suv'], ['Toyota Land Cruiser Prado', 'suv'], ['Toyota Sequoia', 'suv'], ['Toyota Alphard', 'minivan'],
  ['Lexus ES', 'sedan'], ['Lexus NX', 'crossover'], ['Lexus RX', 'crossover'], ['Lexus GX', 'suv'], ['Lexus LX', 'suv'],
  ['Nissan Patrol', 'suv'], ['Mitsubishi Pajero', 'suv'],
  // Yevropa
  ['Mercedes-Benz C-Class', 'sedan'], ['Mercedes-Benz E-Class', 'sedan'], ['Mercedes-Benz S-Class', 'sedan'],
  ['Mercedes-Benz GLC', 'crossover'], ['Mercedes-Benz GLE', 'crossover'], ['Mercedes-Benz GLS', 'suv'],
  ['Mercedes-Benz G-Class', 'suv'], ['Mercedes-Benz V-Class', 'minivan'], ['BMW 3 Series', 'sedan'],
  ['BMW 5 Series', 'sedan'], ['BMW 7 Series', 'sedan'], ['BMW X3', 'crossover'], ['BMW X5', 'crossover'],
  ['BMW X6', 'crossover'], ['BMW X7', 'suv'], ['Audi A6', 'sedan'], ['Audi Q7', 'suv'], ['Porsche Cayenne', 'suv'],
  ['Range Rover', 'suv'], ['Range Rover Sport', 'suv'], ['Volkswagen Polo', 'sedan'], ['Volkswagen ID.4', 'crossover'],
  ['Volkswagen ID.6', 'crossover'], ['Volkswagen Tiguan', 'crossover'], ['Skoda Octavia', 'sedan'],
  ['Lada Vesta', 'sedan'], ['Lada Granta', 'sedan'], ['Lada Niva', 'crossover'],
];

function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9а-я]/g, '');
}

export function suggestModels(query: string, limit = 6): string[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const [name] of MODELS) {
    const n = norm(name);
    const model = norm(name.split(' ').slice(1).join(' '));
    if (n.startsWith(q) || model.startsWith(q)) starts.push(name);
    else if (n.includes(q)) contains.push(name);
  }
  return [...starts, ...contains].slice(0, limit);
}

export function guessClass(model: string): CarClassKey | null {
  const q = norm(model);
  if (!q) return null;
  let best: M | null = null;
  for (const m of MODELS) {
    const n = norm(m[0]);
    const short = norm(m[0].split(' ').slice(1).join(' '));
    if (n === q || short === q) return m[1];
    if (!best && (q.includes(short) && short.length >= 3)) best = m;
  }
  return best ? best[1] : null;
}
