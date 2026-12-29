import type { ClothingCategory, ClothingItem, ClothingStoreId, FoodItem, FoodStoreId } from '../types';

export const CATEGORY_LABELS: Record<ClothingCategory, string> = {
  pants_skirts: 'Pants & Skirts',
  shirts_blouses: 'Shirts & Blouses',
  underwear: 'Underwear',
  bras: 'Bras',
  shoes: 'Shoes',
  hoodies_coats: 'Hoodies & Coats',
  piercings: 'Piercings',
  purses: 'Purses',
  dresses: 'Dresses',
};

export const CATEGORY_COUNTS: Record<ClothingCategory, number> = {
  pants_skirts: 30,
  shirts_blouses: 30,
  underwear: 30,
  bras: 30,
  shoes: 30,
  hoodies_coats: 30,
  piercings: 15,
  purses: 20,
  dresses: 15,
};

const GOTH_PALETTE = [
  ['#111114', '#8b1e2d'],
  ['#1a1a22', '#c0c4cc'],
  ['#20141c', '#6a1b4d'],
  ['#0f1218', '#3c4858'],
  ['#281818', '#992222'],
  ['#18181b', '#d4af37'],
  ['#2d2433', '#7f5a83'],
  ['#141916', '#3d5a45'],
  ['#231f20', '#9e9599'],
  ['#301018', '#e2d4d8'],
];

const AERO_PALETTE = [
  ['#1b365d', '#f4f6f8'],
  ['#c9404b', '#1b365d'],
  ['#2d6a4f', '#e9d8a6'],
  ['#f2e9e4', '#3a6ea5'],
  ['#4a7c9b', '#fdf8f0'],
  ['#d8a47f', '#22333b'],
  ['#e07a9d', '#ffffff'],
  ['#3d5a80', '#98c1d9'],
  ['#6c757d', '#f8f9fa'],
  ['#b5c99a', '#283618'],
];

const GOTH_NAMES: Record<ClothingCategory, string[]> = {
  pants_skirts: [
    'Bondage Strap Cargo Pants', 'Black Pleated Tartan Skirt', 'Vinyl Low-Rise Trousers',
    'Ripped Waxed Skinny Jeans', 'Buckled Cyber-Goth Pants', 'Velvet Maxi Skirt',
    'Pinstripe Wide-Leg Slacks', 'Chain-Trim Mini Skirt', 'Distressed Charcoal Jeans',
    'Lace-Up Corset Trousers', 'Plaid Punk Kilt Skirt', 'High-Waist Grommet Pants',
    'Mesh Layered Midi Skirt', 'Studded Pocket Capri Pants', 'Oxblood Velvet Flares',
    'Split-Hem Noir Skirt', 'Zipper Knee Moto Jeans', 'Silver Ring Pleat Skirt',
    'Asymmetric Draped Skirt', 'Washed Black Bootcut Jeans', 'Ribbed Knit Flare Pants',
    'D-Ring Utility Joggers', 'Tulle Underlay Mini Skirt', 'Crosshatch Twill Trousers',
    'Satin Ribbon Cargo Skirt', 'Raw-Hem Cigarette Jeans', 'Lace-Insert Pencil Skirt',
    'Safety-Pin Checkered Pants', 'Flared Gothic Corduroys', 'Matte Faux-Leather Skirt',
  ],
  shirts_blouses: [
    'Victorian Lace Jabot Blouse', 'Distressed Batwing Tee', 'Sheer Mesh Long-Sleeve Top',
    'Crimson Velvet Choker Top', 'Eyelet Corset Cami', 'Ruffled Collar Poplin Shirt',
    'Acid-Wash Band Tee', 'Off-Shoulder Striped Knit', 'Buckled Halter Top',
    'Bell-Sleeve Organza Blouse', 'Fishnet Layered Tank', 'Safety-Pin Cropped Tee',
    'Pinstripe Fitted Button-Up', 'Lace-Trim Peasant Blouse', 'Studded Cold-Shoulder Top',
    'Noir Silk Tie-Neck Blouse', 'Skull Jacquard Raglan', 'Ribbed Keyhole Turtleneck',
    'Gothic Arch Graphic Tee', 'Pintuck Sleeve Satin Shirt', 'Asymmetric Wrap Top',
    'D-Ring Strappy Tank', 'Velour Square-Neck Top', 'Moonphase Print Baby Tee',
    'Tiered Frill Camisole', 'Two-Tone Raglan Henley', 'Smocked Waist Peplum Top',
    'Chain-Strap Velvet Cami', 'Burnout Rose Mesh Top', 'Raw-Seam Ribbed Longsleeve',
  ],
  underwear: [
    'Obsidian Lace Hipster', 'Crimson Ribbon Cheeky', 'Fishnet Trim Bikini',
    'Velvet Band Boyshort', 'Cross-Stitch Cotton Brief', 'Sheer Mesh Thong',
    'Noir Scallop Edge Bikini', 'Plum Satin High-Waist', 'Striped Punk Boyshort',
    'Lace-Back Tangas', 'Silver Eyelet Hipster', 'Grommet Side Brief',
    'Burgundy Bow Cheeky', 'Rose Jacquard Bikini', 'Micro-Modal Black Thong',
    'Charcoal Picot Trim Brief', 'Skull-Print Cotton Hipster', 'Keyhole Satin Cheeky',
    'Double-Strap Mesh Brief', 'Midnight Lace Boyshort', 'Ruby Piping Bikini',
    'Ruffled Hem Cheeky', 'Sheer Dot Noir Thong', 'Ribbed Cotton Hipster',
    'Dark Tartan Boyshort', 'Flocked Velvet Brief', 'Lace Panel High-Leg',
    'Onyx Seamless Cheeky', 'Garnet Trim Bikini', 'Choker-Strap Lace Thong',
  ],
  bras: [
    'Noir Strappy Cage Bra', 'Crimson Lace Balconette', 'Velvet Trim Bralette',
    'Silver Ring Plunge Bra', 'Sheer Mesh Longline Bra', 'Burgundy Satin Demi',
    'Cross-Back Gothic Bralette', 'Lace-Up Front Corset Bra', 'Obsidian Push-Up Demi',
    'Rose Embroidered Plunge', 'Eyelet Strap Triangle Bra', 'Plum Scallop Bralette',
    'Satin Bow Balconette', 'Mesh Insert Racerback', 'Velour Band Soft Bra',
    'Studded Strap Longline', 'Midnight Floral Demi', 'Choker-Neck Lace Bralette',
    'Ribbed Matte Sport Bralette', 'Ruby Piping Push-Up', 'Keyhole Satin Plunge',
    'Fishnet Overlay Demi', 'Charcoal T-Shirt Bra', 'Grommet Strap Bralette',
    'Garnet Lace Longline', 'Raw-Edge Cotton Bralette', 'Black Swan Halter Bra',
    'Tulle Trim Balconette', 'Noir Microfiber Demi', 'Velvet Cup Plunge Bra',
  ],
  shoes: [
    'Chunky 4-Buckle Platform Boots', 'Knee-High Lace-Up Combats', 'Pointed Creeper Oxfords',
    'Patent Mary Jane Platforms', 'Studded Ankle Moto Boots', 'Velvet Wedge Mary Janes',
    'Triple-Strap Demonia Boots', 'Distressed Suede Chelsea', 'Chain-Trim Stiletto Boots',
    'Oxblood Polished Brogues', 'Steel-Toe Mid-Calf Boots', 'Ribbon-Lace Victorian Boots',
    'Chunky Lug-Sole Loafers', 'Zip-Front Tall Riding Boots', 'Buckled Gladiator Platforms',
    'Black Canvas High-Tops', 'Suede Platform Creepers', 'Silver Grommet Ankle Boots',
    'Matte Leather Derby Shoes', 'Pointed Buckle Kitten Heels', 'Tartan Insert Skate Shoes',
    'High-Platform Harness Boots', 'Minimalist Noir Ballet Flats', 'Quilted Combat Boots',
    'Pebbled Leather Monk Straps', 'Split-Sole Dance Boots', 'Cross-Strap Wedge Heels',
    'Ribbed Knit Sock Boots', 'Low-Top Studded Sneakers', 'Crimson Heel Ankle Boots',
  ],
  hoodies_coats: [
    'Cat-Ear Zip Hoodie', 'Victorian Tailored Trench Coat', 'Oversized Ribcage Zip-Up',
    'Faux-Fur Trim Capelet', 'Double-Breasted Wool Pea Coat', 'Distressed Patch Pullover',
    'Belted Matte Moto Jacket', 'Velvet Hooded Dusters', 'Buckled Military Greatcoat',
    'Raw-Edge Cropped Zip Hoodie', 'Plaid Lined Varsity Jacket', 'Gothic Lace-Back Parka',
    'High-Collar Vampire Jacket', 'Boxy Charcoal Pullover', 'Faux-Leather Biker Jacket',
    'Hooded Poncho Cloak', 'Quilted Bomber Jacket', 'Pinstripe Cropped Blazer',
    'Studded Shoulder Denim Jacket', 'Longline Draped Cardigan', 'Fleece-Lined Shearling Coat',
    'D-Ring Strap Track Jacket', 'Velour Gothic Zip Hoodie', 'Asymmetric Wrap Coat',
    'Checkered Lining Anorak', 'Satin Trim Bolero Jacket', 'Heavyweight Thermal Hoodie',
    'Corset-Back Wool Coat', 'Woven Tapestry Duster', 'Oxblood Corduroy Shacket',
  ],
  piercings: [
    'Silver Septum Clicker Ring', 'Double Lip Spider Bites', 'Onyx Eyebrow Barbell',
    'Titanium Nose Stud Pair', 'Triple Helix Cuff Set', 'Industrial Scaffold Bar',
    'Black Horseshoe Septum', 'Gothic Cross Dangle Earrings', 'Silver Spike Labret',
    'Crescent Moon Nostril Ring', 'Ruby Belly Button Barbell', 'Chain Bridge Connector',
    'Steel Captive Bead Hoops', 'Bat Wing Ear Studs', 'Conch Shield Ring',
  ],
  purses: [
    'Coffin-Shaped Crossbody', 'Studded Leather Satchel', 'Velvet Batwing Tote',
    'Silver Chain Shoulder Bag', 'Buckled Mini Backpack', 'Patent Heart Clutch',
    'Distressed Messenger Bag', 'Rose Lace Evening Pouch', 'Grommet Belt Hip Bag',
    'Quilted Noir Bowler Bag', 'Spiked Crescent Hobo', 'Onyx Hardware Tote',
    'Tartan Plaid Crossbody', 'Skull-Clasp Frame Purse', 'Matte Cylinder Bag',
    'Velour Fringe Clutch', 'Double-Zip Moto Satchel', 'Clear Vinyl Insert Tote',
    'Oxblood Structured Handbag', 'Safety-Pin Canvas Messenger',
  ],
  dresses: [
    'Velvet Lace-Up Babydoll', 'Victorian High-Neck Midi', 'Asymmetric Mesh Slip Dress',
    'Black Tartan Pinafore', 'Burgundy Off-Shoulder Gown', 'Pleated Collar Skater Dress',
    'Sheer Sleeve A-Line Dress', 'Corset-Bodice Velvet Mini', 'Ruffled Hem Gothic Sundress',
    'Longline Satin Slip Dress', 'Pinstripe Halter Mini', 'Lace Overlay Cocktail Dress',
    'Tiered Tulle Witchy Dress', 'Ribbed Knit Sweater Dress', 'Strappy Harness Bodycon',
  ],
};

const AERO_NAMES: Record<ClothingCategory, string[]> = {
  pants_skirts: [
    'Classic Low-Rise Bootcut Jeans', 'Light-Wash Destroyed Denim', 'Plaid Pleated Mini Skirt',
    'Soft Fleece Logo Sweatpants', 'Khaki Twill Cargo Shorts', 'Dark Rinse Straight Jeans',
    'Denim Cutoff Jean Skirt', 'Striped Drawstring Lounge Pants', 'Navy Corduroy Flares',
    'Rolled-Cuff Boyfriend Jeans', 'A-Line Chambray Skirt', 'Heathered Grey Yoga Pants',
    'Mid-Wash Whiskered Jeans', 'Tiered Eyelet Mini Skirt', 'Olive Utility Cargo Pants',
    'White Canvas Capris', 'Seersucker Summer Skirt', 'Fold-Over Waist Joggers',
    'Vintage Indigo Skinny Jeans', 'Checkered Board Shorts', 'Poplin Belted Bermudas',
    'Coral Twill Mini Skirt', 'Classic Carpenter Jeans', 'Soft Knit Beach Pants',
    'Patch-Pocket Denim Skirt', 'Heather Navy Track Pants', 'Faded Sky Bootcut Jeans',
    'Gingham Ruffle Skirt', 'Slim Chino Khakis', 'Distressed Hem Capris',
  ],
  shirts_blouses: [
    'Classic 1987 Graphic Tee', 'Pique Fitted Polo Shirt', 'Striped Long-Sleeve Henley',
    'Smocked Cotton Cami', 'Plaid Roll-Tab Flannel', 'Soft V-Neck Layering Tee',
    'Varsity Crest Raglan', 'Eyelet Tie-Front Blouse', 'Coastal Surf Graphic Tank',
    'Ruffled Placket Button-Down', 'Heathered Crewneck Tee', 'Lace-Trim Ribbed Cami',
    'Colorblock Baseball Tee', 'Floral Poplin Babydoll Top', 'Pocket Striped T-Shirt',
    'Lightweight Cable-Knit Tee', 'Off-Shoulder Beach Tunic', 'Anchor Print Knit Tank',
    'Brushed Twill Camp Shirt', 'Waffle-Knit Longsleeve', 'Gingham Sleeveless Blouse',
    'Sequin Script Logo Tee', 'Soft Jersey Scoop Neck', 'Tie-Dye Summer Tank',
    'Contrast-Stitch Polo', 'Pintuck Cotton Peasant Top', 'Athletic Mesh Jersey Top',
    'Nautical Stripe Boatneck', 'Cropped Ribbed Henley', 'Breezy Linen Wrap Top',
  ],
  underwear: [
    'Soft Cotton Stripe Bikini', 'Logo Elastic Boyshort', 'Floral Print Hipster',
    'Pastel Lace-Trim Cheeky', 'Classic Grey Cotton Brief', 'Polka Dot Bikini',
    'Sky Blue Picot Hipster', 'Coral Knit Boyshort', 'Navy Anchor Cheeky',
    'Sheer Lace Edge Bikini', 'Seamless Blush Thong', 'Mint Striped Cotton Brief',
    'Heathered Pink Boyshort', 'Microfiber Smooth Hipster', 'Gingham Trim Bikini',
    'Ruffled Cotton Cheeky', 'White Ribbed Cotton Brief', 'Turquoise Logo Hipster',
    'Heart Print Boyshort', 'Soft Jersey Bikini', 'Butter Yellow Cheeky',
    'Lavender Scallop Brief', 'Seafoam Cotton Hipster', 'Peach Lace-Back Cheeky',
    'Plaid Flannel Boyshort', 'Classic Ivory Bikini', 'Berry Trim Cotton Brief',
    'Daisy Print Hipster', 'Soft Stretch Thong', 'Coastal Wave Boyshort',
  ],
  bras: [
    'Soft Cotton Logo Bralette', 'Smooth T-Shirt Demi Bra', 'Pastel Lace Triangle Bra',
    'Racerback Sport Bralette', 'Navy Stripe Push-Up Demi', 'Blush Scallop Balconette',
    'Seamless Lounge Bralette', 'White Eyelet Cotton Bra', 'Sky Blue Plunge Demi',
    'Coral Ribbed Crop Bralette', 'Floral Print Soft Cup Bra', 'Grey Heather Sport Bra',
    'Pink Lace-Trim Demi', 'Mint Microfiber Push-Up', 'Double-Strap Cotton Bralette',
    'Nude Smooth T-Shirt Bra', 'Polka Dot Plunge Bra', 'Ivory Satin Balconette',
    'Cross-Back Yoga Bralette', 'Seafoam Lace Bralette', 'Soft Jersey Triangle Bra',
    'Berry Trim Push-Up Demi', 'Gingham Strap Bralette', 'Periwinkle Demi Bra',
    'Light Support Tank Bra', 'Daisy Embroidered Bralette', 'Classic Black Smooth Demi',
    'Turquoise Band Bralette', 'Honey Knit Soft Bra', 'Classic Fit Balconette',
  ],
  shoes: [
    'Classic Canvas Deck Sneakers', 'Braided Leather Flip-Flops', 'Suede Moccasin Slippers',
    'Low-Top White Court Shoes', 'Ribbon Wedge Espadrilles', 'Shearling Ankle Boots',
    'Striped Slide Sandals', 'Classic Running Trainers', 'Strappy Tan Flat Sandals',
    'Faded Denim Slip-Ons', 'Leather Boat Shoes', 'Suede Fringe Ankle Boots',
    'Pink Canvas High-Tops', 'Cushioned Beach Thongs', 'Soft Ballet Flats',
    'Navy Mesh Athletic Shoes', 'Cork-Footbed Slide Sandals', 'Light Brown Riding Boots',
    'Checkered Slip-On Sneakers', 'Metallic T-Strap Sandals', 'White Leather Skate Shoes',
    'Knit Collar Winter Boots', 'Coral Canvas Espadrilles', 'Gladiator Flat Sandals',
    'Suede Desert Chukka Boots', 'Pastel Lace-Up Kicks', 'Perforated Leather Loafers',
    'Micro-Suede Platform Flats', 'Retro Track Runners', 'Beige Strappy Wedges',
  ],
  hoodies_coats: [
    'Full-Zip Applique Hoodie', 'Fleece-Lined Puffer Vest', 'Classic Varsity Letter Jacket',
    'Heavyweight Pullover Hoodie', 'Light-Wash Trucker Jacket', 'Sherpa-Trim Zip Parka',
    'Striped Zip-Up Track Jacket', 'Quilted Coastal Puffer Coat', 'Soft Cable-Knit Cardigan',
    'Brushed Wool Peacoat', 'Windbreaker Rain Anorak', 'Classic Raglan Zip Hoodie',
    'Corduroy Sherpa Collar Jacket', 'Preppy Navy Blazer', 'Boyfriend Knit Duster',
    'Heathered Half-Zip Fleece', 'Olive Field Utility Jacket', 'Cropped Denim Jacket',
    'Thermal Lined Hoodie', 'Plaid Shacket Overshirt', 'Soft Waffle Open Cardigan',
    'Belted Khaki Trench', 'Faux-Fur Hooded Bomber', 'Athletic Nylon Pullover',
    'Washed Canvas Chore Coat', 'Pastel Zip Fleece Jacket', 'Coastal Hooded Poncho',
    'Button-Front Sweater Coat', 'Retro Colorblock Windbreaker', 'Cozy Sherpa Pullover',
  ],
  piercings: [
    'Tiny Gold Hoop Earrings', 'Cubic Zirconia Stud Pair', 'Turquoise Bead Studs',
    'Silver Heart Nose Stud', 'Layered Pearl Cartilage', 'Rose Gold Helix Cuff',
    'Starfish Charm Studs', 'Pave Crystal Belly Ring', 'Delicate Silver Ear Climbers',
    'Minimalist Bar Studs', 'Daisy Flower Nose Ring', 'Tiny Anchor Studs',
    'Gold Twist Huggie Hoops', 'Aqua Opal Labret Stud', 'Triple Ball Ear Set',
  ],
  purses: [
    'Quilted Nylon Tote Bag', 'Striped Canvas Beach Tote', 'Distressed Tan Crossbody',
    'Plaid Mini Shoulder Bag', 'Soft Canvas Messenger', 'Braided Strap Hobo Bag',
    'Denim Patchwork Purse', 'Floral Print Drawstring', 'Preppy Navy Duffel Tote',
    'Coral Woven Straw Bag', 'Classic Leather Satchel', 'Varsity Logo Wristlet',
    'Polka Dot Cosmetic Clutch', 'Suede Fringe Crossbody', 'Seersucker Weekend Tote',
    'White Perforated Shoulder', 'Mini Khaki Backpack', 'Metallic Evening Clutch',
    'Turquoise Canvas Satchel', 'Checkered Everyday Tote',
  ],
  dresses: [
    'Tiered Cotton Sundress', 'Smocked Halter Maxi Dress', 'Denim Pinafore Mini',
    'Navy Striped Polo Dress', 'Eyelet White Beach Dress', 'Floral Wrap Midi Dress',
    'Soft Jersey Tank Dress', 'Gingham Tie-Strap Mini', 'Cable-Knit Sweater Dress',
    'Chambray Shirt Dress', 'Coral Ruffle Sundress', 'Pleated Tennis Dress',
    'Lace-Trim Slip Sundress', 'Plaid Flannel Shirt Dress', 'Breezy Linen Shift Dress',
  ],
};

function basePrice(cat: ClothingCategory, isGoth: boolean, idx: number): number {
  const ranges: Record<ClothingCategory, [number, number]> = {
    pants_skirts: [24.5, 59.5],
    shirts_blouses: [12.5, 34.5],
    underwear: [5.5, 11.5],
    bras: [14.5, 32.5],
    shoes: [22.0, 74.99],
    hoodies_coats: [32.5, 89.5],
    piercings: [6.99, 19.99],
    purses: [18.5, 49.5],
    dresses: [29.5, 64.5],
  };
  const [min, max] = ranges[cat];
  const spread = ((idx * 7) % 10) / 10;
  const premium = isGoth ? 1.08 : 1.0;
  const raw = (min + (max - min) * spread) * premium;
  return Math.round(raw * 2) / 2 - 0.01 < 0 ? Number(raw.toFixed(2)) : Number((Math.floor(raw) + 0.5).toFixed(2));
}

function buildStoreCatalog(storeId: ClothingStoreId): ClothingItem[] {
  const isGoth = storeId === 'raven_thorn';
  const namesMap = isGoth ? GOTH_NAMES : AERO_NAMES;
  const palette = isGoth ? GOTH_PALETTE : AERO_PALETTE;
  const styles: ClothingItem['materialStyle'][] = isGoth
    ? ['leather', 'velvet', 'lace', 'matte', 'denim', 'satin']
    : ['denim', 'matte', 'knit', 'satin', 'lace', 'matte'];

  const items: ClothingItem[] = [];
  (Object.keys(CATEGORY_COUNTS) as ClothingCategory[]).forEach((cat) => {
    const count = CATEGORY_COUNTS[cat];
    const names = namesMap[cat];
    for (let i = 0; i < count; i++) {
      const [c, a] = palette[(i + cat.length) % palette.length];
      const price = basePrice(cat, isGoth, i);
      items.push({
        id: `${storeId}_${cat}_${i + 1}`,
        storeId,
        category: cat,
        name: names[i % names.length],
        price,
        colorHex: c,
        accentHex: a,
        materialStyle: cat === 'piercings' ? 'metal' : styles[(i + 1) % styles.length],
        variant: i % 5,
        description: isGoth
          ? `2008 alternative mall staple crafted with dark finish hardware and sculpted fit.`
          : `Authentic 2008 coastal prep silhouette with soft brushed finish and tailored fit.`,
        eraTag: i < 4 ? '2008 Classic' : undefined,
      });
    }
  });
  return items;
}

export const CLOTHING_CATALOG: Record<ClothingStoreId, ClothingItem[]> = {
  raven_thorn: buildStoreCatalog('raven_thorn'),
  harbor_coast: buildStoreCatalog('harbor_coast'),
};

export const CLOTHING_STORE_META: Record<ClothingStoreId, { name: string; tagline: string; color: string }> = {
  raven_thorn: {
    name: 'Raven & Thorn',
    tagline: 'Alternative • Gothic • Industrial Apparel (2008 Edition)',
    color: '#8b1e2d',
  },
  harbor_coast: {
    name: 'Harbor & Coast',
    tagline: 'Classic Coastal Mall Prep • Est. 1987 (2008 Edition)',
    color: '#1b365d',
  },
};

export const FOOD_MENUS: Record<FoodStoreId, { name: string; color: string; accent: string; tagline: string; items: FoodItem[] }> = {
  taco_bell: {
    name: 'Taco Bell',
    color: '#5b2c86',
    accent: '#f5b82e',
    tagline: 'Think Outside the Bun • 2008 Menu Prices',
    items: [
      { id: 'tb_1', restaurantId: 'taco_bell', name: 'Crunchy Taco', price: 0.89, category: 'Entree', description: 'Seasoned beef, crisp lettuce, cheddar cheese.' },
      { id: 'tb_2', restaurantId: 'taco_bell', name: 'Crunchwrap Supreme', price: 2.59, category: 'Entree', description: 'Grilled flour tortilla with tostada shell & nacho cheese.' },
      { id: 'tb_3', restaurantId: 'taco_bell', name: 'Burrito Supreme', price: 2.69, category: 'Entree', description: 'Refried beans, beef, red sauce, sour cream.' },
      { id: 'tb_4', restaurantId: 'taco_bell', name: 'Cheesy Gordita Crunch', price: 2.39, category: 'Entree', description: 'Warm flatbread melted over a crunchy shell.' },
      { id: 'tb_5', restaurantId: 'taco_bell', name: 'Nachos BellGrande', price: 3.19, category: 'Side', description: 'Loaded tortilla chips with beef, beans, and sour cream.' },
      { id: 'tb_6', restaurantId: 'taco_bell', name: 'MTN Dew Baja Blast (Medium)', price: 1.49, category: 'Drink', description: 'Cold tropical lime fountain soda.' },
      { id: 'tb_7', restaurantId: 'taco_bell', name: 'Cinnamon Twists', price: 0.89, category: 'Dessert', description: 'Crispy puffed corn twists dusted in cinnamon sugar.' },
    ],
  },
  mcdonalds: {
    name: "McDonald's",
    color: '#c8102e',
    accent: '#ffc72c',
    tagline: "i'm lovin' it • 2008 Dollar Menu & Classics",
    items: [
      { id: 'mc_1', restaurantId: 'mcdonalds', name: 'McDouble', price: 1.00, category: 'Entree', description: '2008 Dollar Menu classic double cheeseburger.' },
      { id: 'mc_2', restaurantId: 'mcdonalds', name: 'McChicken', price: 1.00, category: 'Entree', description: 'Crispy seasoned chicken, lettuce, mayo.' },
      { id: 'mc_3', restaurantId: 'mcdonalds', name: 'Big Mac Extra Value Meal', price: 5.19, category: 'Combo', description: 'Big Mac, medium fries, and medium drink.' },
      { id: 'mc_4', restaurantId: 'mcdonalds', name: '10pc Chicken McNuggets', price: 3.99, category: 'Entree', description: 'Served with classic 2008 dipping sauces.' },
      { id: 'mc_5', restaurantId: 'mcdonalds', name: 'Medium French Fries', price: 1.69, category: 'Side', description: 'World famous golden fries.' },
      { id: 'mc_6', restaurantId: 'mcdonalds', name: 'Oreo McFlurry', price: 2.29, category: 'Dessert', description: 'Vanilla soft serve blended with crushed Oreo cookies.' },
      { id: 'mc_7', restaurantId: 'mcdonalds', name: 'Sweet Tea (Large)', price: 1.00, category: 'Drink', description: 'Fresh-brewed southern style sweet tea.' },
    ],
  },
  arbys: {
    name: "Arby's",
    color: '#b32017',
    accent: '#f4efe6',
    tagline: "I'm Thinkin' Arby's • 2008 Menu Prices",
    items: [
      { id: 'ab_1', restaurantId: 'arbys', name: 'Classic Roast Beef', price: 2.99, category: 'Entree', description: 'Thinly sliced slow-roasted beef on sesame bun.' },
      { id: 'ab_2', restaurantId: 'arbys', name: "Beef 'n Cheddar", price: 3.79, category: 'Entree', description: 'Warm cheddar cheese sauce & tangy Red Ranch.' },
      { id: 'ab_3', restaurantId: 'arbys', name: 'Market Fresh Turkey & Swiss', price: 4.99, category: 'Entree', description: 'Thick-sliced honey wheat bread.' },
      { id: 'ab_4', restaurantId: 'arbys', name: 'Curly Fries (Medium)', price: 1.89, category: 'Side', description: 'Seasoned spiral-cut potatoes.' },
      { id: 'ab_5', restaurantId: 'arbys', name: 'Mozzarella Sticks (4pc)', price: 2.79, category: 'Side', description: 'Crispy breaded cheese sticks with marinara.' },
      { id: 'ab_6', restaurantId: 'arbys', name: 'Jamocha Shake (Regular)', price: 2.39, category: 'Drink', description: 'Signature coffee and chocolate shake.' },
    ],
  },
  subway: {
    name: 'Subway',
    color: '#006f3c',
    accent: '#ffc220',
    tagline: '$5 Footlongs! • Eat Fresh 2008',
    items: [
      { id: 'sb_1', restaurantId: 'subway', name: 'Italian B.M.T. Footlong', price: 5.00, category: 'Entree', description: 'Genoa salami, pepperoni, Black Forest ham.' },
      { id: 'sb_2', restaurantId: 'subway', name: 'Meatball Marinara Footlong', price: 5.00, category: 'Entree', description: 'Savory meatballs drenched in marinara & provolone.' },
      { id: 'sb_3', restaurantId: 'subway', name: 'Cold Cut Combo Footlong', price: 5.00, category: 'Entree', description: 'Classic 2008 $5 Footlong special.' },
      { id: 'sb_4', restaurantId: 'subway', name: 'Sweet Onion Chicken Teriyaki', price: 5.00, category: 'Entree', description: 'Warm teriyaki chicken strips on Italian Herbs & Cheese.' },
      { id: 'sb_5', restaurantId: 'subway', name: 'Cookies (3-Pack)', price: 1.50, category: 'Dessert', description: 'White chocolate macadamia & chocolate chip.' },
      { id: 'sb_6', restaurantId: 'subway', name: 'Chips & 21oz Fountain Drink', price: 1.99, category: 'Side', description: 'Make any footlong a meal.' },
    ],
  },
};
