import type { LevelId } from './types'

/** Kannada lettering for signs. Transliterated by us: have a native reader check before it goes on anything printed. */
export const LEVEL_KN: Record<LevelId, string> = {
  LG: 'ಕೆಳ ನೆಲಮಹಡಿ', UG: 'ಮೇಲ್ ನೆಲಮಹಡಿ', FF: 'ಮೊದಲ ಮಹಡಿ', SF: 'ಎರಡನೇ ಮಹಡಿ', TF: 'ಮೂರನೇ ಮಹಡಿ', '4F': 'ನಾಲ್ಕನೇ ಮಹಡಿ', RF: 'ತಾರಸಿ',
}
export const MALL_KN = 'ನೆಕ್ಸಸ್ ಶಾಂತಿನಿಕೇತನ'
export const NAME_KN: Record<string, string> = {
  'Reliance Digital': 'ರಿಲಯನ್ಸ್ ಡಿಜಿಟಲ್', Maduloka: 'ಮಧುಲೋಕ', 'Melting Hearts': 'ಮೆಲ್ಟಿಂಗ್ ಹಾರ್ಟ್ಸ್', 'Go Pizza': 'ಗೋ ಪಿಜ್ಜಾ', 'Chai Point': 'ಚಾಯ್ ಪಾಯಿಂಟ್',
  'Health & Glow': 'ಹೆಲ್ತ್ ಅಂಡ್ ಗ್ಲೋ', Lavonne: 'ಲವೋನ್', Lenskart: 'ಲೆನ್ಸ್‌ಕಾರ್ಟ್', Miniso: 'ಮಿನಿಸೋ', "Leon's Burgers & Wings": 'ಲಿಯಾನ್ಸ್ ಬರ್ಗರ್ಸ್', Salt: 'ಸಾಲ್ಟ್',
  'Mad Over Donuts': 'ಮ್ಯಾಡ್ ಓವರ್ ಡೋನಟ್ಸ್', 'Rolls On Wheels': 'ರೋಲ್ಸ್ ಆನ್ ವೀಲ್ಸ್', Noodle: 'ನೂಡಲ್', 'Smoke House Deli': 'ಸ್ಮೋಕ್ ಹೌಸ್ ಡೆಲಿ', 'Guntur Mirchi': 'ಗುಂಟೂರು ಮಿರ್ಚಿ',
  'SPAR Hypermarket': 'ಸ್ಪಾರ್', Decathlon: 'ಡೆಕಾಥ್ಲಾನ್', 'Atrium Event Floor': 'ಏಟ್ರಿಯಂ ಕಾರ್ಯಕ್ರಮ ವೇದಿಕೆ', 'Madras Coffee House': 'ಮದ್ರಾಸ್ ಕಾಫಿ ಹೌಸ್', Vaya: 'ವಯಾ', Mobikins: 'ಮೊಬಿಕಿನ್ಸ್', Spinny: 'ಸ್ಪಿನ್ನಿ', Lenovo: 'ಲೆನೊವೊ',
  'The Fry Shack': 'ದ ಫ್ರೈ ಶ್ಯಾಕ್', Lifestyle: 'ಲೈಫ್‌ಸ್ಟೈಲ್', BlueStone: 'ಬ್ಲೂಸ್ಟೋನ್', Swarovski: 'ಸ್ವರೋವ್‌ಸ್ಕಿ', 'Apple iPlanet': 'ಐಪ್ಲಾನೆಟ್', 'Shaya by CaratLane': 'ಶಾಯಾ',
  Kevabox: 'ಕೇವಾಬಾಕ್ಸ್', 'William Penn': 'ವಿಲಿಯಂ ಪೆನ್', CaratLane: 'ಕ್ಯಾರಟ್‌ಲೇನ್', 'Zimson Swiss': 'ಜಿಮ್ಸನ್ ಸ್ವಿಸ್', 'Punjab Grill': 'ಪಂಜಾಬ್ ಗ್ರಿಲ್', Toscano: 'ಟೋಸ್ಕಾನೋ',
  YouMee: 'ಯೂಮೀ', Westside: 'ವೆಸ್ಟ್‌ಸೈಡ್', MAC: 'ಮ್ಯಾಕ್', GIVA: 'ಗಿವಾ', 'Forest Essentials': 'ಫಾರೆಸ್ಟ್ ಎಸೆನ್ಷಿಯಲ್ಸ್', SoulTree: 'ಸೋಲ್‌ಟ್ರೀ', 'Edge by Croma': 'ಎಡ್ಜ್ ಬೈ ಕ್ರೋಮಾ',
  'Kama Ayurveda': 'ಕಾಮ ಆಯುರ್ವೇದ', Mamaearth: 'ಮಾಮಾಅರ್ಥ್', Nykaa: 'ನೈಕಾ', 'The Groot Bar': 'ದ ಗ್ರೂಟ್ ಬಾರ್', 'Third Wave Coffee': 'ಥರ್ಡ್ ವೇವ್ ಕಾಫಿ', Aldo: 'ಆಲ್ಡೋ', ORRA: 'ಓರಾ',
  Tanishq: 'ತನಿಷ್ಕ್', 'H&M': 'ಎಚ್ ಅಂಡ್ ಎಂ', Samsung: 'ಸ್ಯಾಮ್‌ಸಂಗ್', 'Harman Kardon': 'ಹರ್ಮನ್ ಕಾರ್ಡನ್', Starbucks: 'ಸ್ಟಾರ್‌ಬಕ್ಸ್', Qmin: 'ಕ್ಯೂಮಿನ್', Smoor: 'ಸ್ಮೂರ್', imoo: 'ಐಮೂ',
  'Faces Canada': 'ಫೇಸಸ್ ಕೆನಡಾ', SUGAR: 'ಶುಗರ್', Solitario: 'ಸೋಲಿಟೇರಿಯೊ', 'Jack & Jones': 'ಜ್ಯಾಕ್ ಅಂಡ್ ಜೋನ್ಸ್', Jockey: 'ಜಾಕಿ', Metro: 'ಮೆಟ್ರೋ', Blackberrys: 'ಬ್ಲ್ಯಾಕ್‌ಬೆರಿಸ್',
  Crocs: 'ಕ್ರಾಕ್ಸ್', 'Van Heusen': 'ವ್ಯಾನ್ ಹುಸೇನ್', 'Louis Philippe': 'ಲೂಯಿ ಫಿಲಿಪ್', MAX: 'ಮ್ಯಾಕ್ಸ್', 'U.S. Polo Assn.': 'ಯು.ಎಸ್. ಪೋಲೊ', "Levi's": 'ಲೀವೈಸ್', Celio: 'ಸೆಲಿಯೊ',
  Skechers: 'ಸ್ಕೆಚರ್ಸ್', 'Indian Terrain': 'ಇಂಡಿಯನ್ ಟೆರೇನ್', 'Page 3': 'ಪೇಜ್ 3', 'Looks Salon': 'ಲುಕ್ಸ್ ಸಲೂನ್', Superdry: 'ಸೂಪರ್‌ಡ್ರೈ', Puma: 'ಪೂಮಾ', Zudio: 'ಜುಡಿಯೋ',
  'Tommy Hilfiger & Calvin Klein': 'ಟಾಮಿ ಹಿಲ್ಫಿಗರ್', Nautica: 'ನಾಟಿಕಾ', Ziom: 'ಜಿಯೋಮ್', 'Smooth Gelato': 'ಸ್ಮೂತ್ ಜೆಲಾಟೋ', 'Cookie Man': 'ಕುಕಿ ಮ್ಯಾನ್', Beardo: 'ಬಿಯರ್ಡೋ',
  Manyavar: 'ಮಾನ್ಯವರ್', Mochi: 'ಮೋಚಿ', 'Toni & Guy': 'ಟೋನಿ ಅಂಡ್ ಗೈ', Enamor: 'ಎನಾಮೋರ್', 'India Circus': 'ಇಂಡಿಯಾ ಸರ್ಕಸ್', Mia: 'ಮಿಯಾ', Mustard: 'ಮಸ್ಟರ್ಡ್', Aurelia: 'ಔರೇಲಿಯಾ',
  Trends: 'ಟ್ರೆಂಡ್ಸ್', 'Fox in the Field': 'ಫಾಕ್ಸ್ ಇನ್ ದ ಫೀಲ್ಡ್', 'Style Union': 'ಸ್ಟೈಲ್ ಯೂನಿಯನ್', 'Go Colors': 'ಗೋ ಕಲರ್ಸ್', W: 'ಡಬ್ಲ್ಯೂ', Chumbak: 'ಚುಂಬಕ್', 'Shahenaz Home': 'ಶಹನಾಜ್ ಹೋಮ್',
  Bata: 'ಬಾಟಾ', Nagas: 'ನಾಗಾಸ್', 'Barbeque Nation': 'ಬಾರ್ಬೆಕ್ಯೂ ನೇಷನ್', Mothercare: 'ಮದರ್‌ಕೇರ್', 'Aarke by Ritu Kumar': 'ಆರ್ಕೆ', 'Home Centre': 'ಹೋಮ್ ಸೆಂಟರ್', Kushals: 'ಕುಶಾಲ್ಸ್',
  Biba: 'ಬೀಬಾ', Indya: 'ಇಂಡ್ಯಾ', Soch: 'ಸೋಚ್', 'Deep Jewels': 'ದೀಪ್ ಜ್ಯುವೆಲ್ಸ್', Caprese: 'ಕ್ಯಾಪ್ರೀಸ್', 'Fab Box': 'ಫ್ಯಾಬ್ ಬಾಕ್ಸ್', 'Twin Birds': 'ಟ್ವಿನ್ ಬರ್ಡ್ಸ್', 'Silver Shine': 'ಸಿಲ್ವರ್ ಶೈನ್',
  'Ibadi Perfumes': 'ಇಬಾದಿ', 'Pixels Food Court': 'ಪಿಕ್ಸೆಲ್ಸ್ ಫುಡ್ ಕೋರ್ಟ್', "Domino's": 'ಡೊಮಿನೋಸ್', KFC: 'ಕೆಎಫ್‌ಸಿ', 'Taste of India': 'ಟೇಸ್ಟ್ ಆಫ್ ಇಂಡಿಯಾ', Picnic: 'ಪಿಕ್ನಿಕ್',
  'Tiffin Express': 'ಟಿಫಿನ್ ಎಕ್ಸ್‌ಪ್ರೆಸ್', 'Burger King': 'ಬರ್ಗರ್ ಕಿಂಗ್', Marhaba: 'ಮರ್ಹಬಾ', 'Doner & Gyros': 'ಡೋನರ್ ಅಂಡ್ ಗೈರೋಸ್', 'Hottey Smokey': 'ಹಾಟಿ ಸ್ಮೋಕಿ', 'WOW! Chicken': 'ವಾವ್! ಚಿಕನ್',
  'Deccan Paradise': 'ಡೆಕ್ಕನ್ ಪ್ಯಾರಡೈಸ್', 'Asia Seven': 'ಏಷ್ಯಾ ಸೆವೆನ್', 'Street Foods by Punjab Grill': 'ಸ್ಟ್ರೀಟ್ ಫುಡ್ಸ್', "McDonald's": 'ಮೆಕ್‌ಡೊನಾಲ್ಡ್ಸ್', 'Taco Bell': 'ಟಾಕೋ ಬೆಲ್',
  'Squeez Juice Bar': 'ಸ್ಕ್ವೀಜ್', 'Krispy Kreme': 'ಕ್ರಿಸ್ಪಿ ಕ್ರೀಮ್', 'Dessert Works': 'ಡೆಸರ್ಟ್ ವರ್ಕ್ಸ್', Roastea: 'ರೋಸ್ಟೀ', 'Sakkath Coffee Guru': 'ಸಖತ್ ಕಾಫಿ ಗುರು',
  'Belgian Waffle Factory': 'ಬೆಲ್ಜಿಯನ್ ವಾಫಲ್', 'Bombay Kulfi': 'ಬಾಂಬೆ ಕುಲ್ಫಿ', Hamleys: 'ಹ್ಯಾಮ್ಲೀಸ್', Cinepolis: 'ಸಿನೆಪೊಲಿಸ್', Timezone: 'ಟೈಮ್‌ಜೋನ್', "Play 'N' Learn": 'ಪ್ಲೇ ಎನ್ ಲರ್ನ್',
  Crossword: 'ಕ್ರಾಸ್‌ವರ್ಡ್', Fitness: 'ಫಿಟ್ನೆಸ್',
}
