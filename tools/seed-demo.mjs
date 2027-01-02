/** Data contoh untuk emulator. Dipakai `npm run dev:local` dan `npm run test:e2e`. */
const H = 3_600_000;
const day = (at) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(at);

export function demoData(now = Date.now()) {
  const product = (id, name, category, price, hpp, extra = {}) => ({
    [`products/${id}`]: {
      id,
      name,
      sku: id.toUpperCase(),
      barcode: '',
      category_id: category,
      price,
      hpp,
      stock: 0,
      unit: 'porsi',
      brand_id: 'moora',
      ...extra,
    },
  });
  const sell = (outlet, id, stock, price = null) => ({
    [`outlet_products/${outlet}_${id}`]: {
      outlet_id: outlet,
      product_id: id,
      is_active: true,
      price,
      stock,
      min_stock: 5,
    },
  });
  const seed = {
    'brands/moora': {
      id: 'moora',
      name: 'Moora Coffee',
      color: '#0983FC',
      is_active: true,
    },
    'outlets/pusat': {
      id: 'pusat',
      brand_id: 'moora',
      name: 'Moora Coffee Pusat',
      code: 'PST',
      address: 'Jl. Pahlawan 10, Magelang',
      phone: '081200000001',
      is_active: true,
      service_mode: 'meja',
      kitchen_enabled: true,
      self_order_enabled: true,
      tables: [
        'Lantai 1 - 1',
        'Lantai 1 - 2',
        'Lantai 1 - 3',
        'Teras - 1',
        'Teras - 2',
      ],
      table_areas: ['Lantai 1', 'Teras'],
      latitude: -7.4706,
      longitude: 110.2178,
      channels: {
        gofood: {
          enabled: true,
          markup: 20,
          commission: 20,
          items: [
            { id: 'latte', price: 28000 },
            { id: 'cookies', off: true },
          ],
        },
        grabfood: { enabled: true, markup: 20, commission: 18 },
      },
    },
    'outlets/gerobak': {
      id: 'gerobak',
      brand_id: 'moora',
      name: 'Moora Gerobak Alun-alun',
      code: 'GRB',
      address: 'Alun-alun Magelang',
      phone: '081200000002',
      is_active: true,
      service_mode: 'kasir',
      latitude: -7.4797,
      longitude: 110.2177,
    },
    'categories/kopi': {
      id: 'kopi',
      name: 'Kopi',
      color: '#9c4f33',
      icon: '☕',
      order: 1,
    },
    'categories/nonkopi': {
      id: 'nonkopi',
      name: 'Non Kopi',
      color: '#0567c4',
      icon: '🥤',
      order: 2,
    },
    'categories/makan': {
      id: 'makan',
      name: 'Makanan',
      color: '#159468',
      icon: '🍛',
      order: 3,
    },
    'categories/camilan': {
      id: 'camilan',
      name: 'Camilan',
      color: '#e0ad3b',
      icon: '🍪',
      order: 4,
      needs_kitchen: false,
    },
    ...product('kopsus', 'Kopi Susu Gula Aren', 'kopi', 18000, 7000, {
      variants: [
        {
          name: 'Ukuran',
          type: 'single',
          required: true,
          options: [
            { name: 'Reguler', price: 0 },
            { name: 'Besar', price: 5000 },
          ],
        },
        {
          name: 'Tambahan',
          type: 'multiple',
          required: false,
          options: [
            { name: 'Extra shot', price: 4000 },
            { name: 'Oat milk', price: 6000 },
          ],
        },
      ],
    }),
    ...product('americano', 'Americano', 'kopi', 15000, 5000),
    ...product('latte', 'Cafe Latte', 'kopi', 22000, 9000),
    ...product('cappuccino', 'Cappuccino', 'kopi', 22000, 9000),
    ...product('manualbrew', 'Manual Brew V60', 'kopi', 25000, 10000),
    ...product('matcha', 'Matcha Latte', 'nonkopi', 24000, 10000),
    ...product('coklat', 'Cokelat Panas', 'nonkopi', 20000, 8000),
    ...product('lecitea', 'Lychee Tea', 'nonkopi', 17000, 6000),
    ...product('esteh', 'Es Teh Manis', 'nonkopi', 8000, 2000),
    ...product('nasgor', 'Nasi Goreng Kampung', 'makan', 28000, 13000),
    ...product('mie', 'Mie Goreng Jawa', 'makan', 26000, 12000),
    ...product(
      'ricebowl',
      'Rice Bowl Ayam Sambal Matah',
      'makan',
      32000,
      15000,
    ),
    ...product('kentang', 'Kentang Goreng', 'camilan', 18000, 7000),
    ...product('cookies', 'Cookies Cokelat', 'camilan', 12000, 5000, {
      barcode: '8991234567890',
      unit: 'pcs',
    }),
    ...product('air', 'Air Mineral 600 ml', 'camilan', 6000, 3000, {
      barcode: '8996001600269',
      unit: 'botol',
    }),
    'payment_methods/tunai': {
      id: 'tunai',
      name: 'Tunai',
      category: 'tunai',
      provider: 'manual',
      is_default: true,
      sort_order: 1,
    },
    'payment_methods/qris': {
      id: 'qris',
      name: 'QRIS',
      category: 'qris',
      provider: 'manual',
      account_name: 'MOORA COFFEE',
      sort_order: 2,
      qris_string:
        '00020101021126570011ID.DANA.WWW011893600915300000000102090000000010303UMI51440014ID.CO.QRIS.WWW0215ID10200000000010303UMI5204581253033605802ID5912MOORA COFFEE6008MAGELANG61055611163046C3B',
    },
    'payment_methods/bca': {
      id: 'bca',
      name: 'Transfer BCA',
      category: 'transfer',
      provider: 'manual',
      bank_name: 'BCA',
      account_number: '1234567890',
      account_name: 'Moora Coffee',
      sort_order: 3,
    },
    'vouchers/hemat': {
      id: 'hemat',
      code: 'HEMAT10',
      type: 'percentage',
      value: 10,
      is_active: true,
      valid_until: null,
    },
    'vouchers/kopi5': {
      id: 'kopi5',
      code: 'KOPI5',
      type: 'nominal',
      value: 5000,
      is_active: true,
      valid_until: null,
      applicable_product_ids: ['kopsus', 'latte'],
    },
    'vouchers/lama': {
      id: 'lama',
      code: 'KADALUARSA',
      type: 'nominal',
      value: 5000,
      is_active: true,
      valid_until: new Date(now - 48 * H).toISOString(),
    },
    'suppliers/roastery': {
      id: 'roastery',
      name: 'Roastery Sumbing',
      phone: '081300000001',
      address: 'Magelang',
      notes: '',
    },
    'expense_categories/operasional': {
      id: 'operasional',
      name: 'Operasional',
      color: '#0567c4',
      icon: '🧾',
      order: 1,
    },
    'expenses/listrik': {
      id: 'listrik',
      title: 'Token listrik',
      category_id: 'operasional',
      amount: 150000,
      payment_method_id: 'tunai',
      date: new Date(now - 20 * H).toISOString(),
      outlet_id: 'pusat',
      created_at: new Date(now).toISOString(),
    },
    'store_settings/1': {
      id: '1',
      store_name: 'Moora Coffee',
      address: 'Jl. Pahlawan 10, Magelang',
      phone: '081200000001',
      receipt_footer: 'Terima kasih, sampai jumpa lagi',
      onboarding_done: true,
      theme_color: '217',
    },
  };
  const ids = Object.keys(seed)
    .filter((k) => k.startsWith('products/'))
    .map((k) => k.slice(9));
  ids.forEach((id, i) => Object.assign(seed, sell('pusat', id, 20 + i * 3)));
  for (const id of [
    'kopsus',
    'americano',
    'esteh',
    'lecitea',
    'cookies',
    'air',
  ])
    Object.assign(
      seed,
      sell('gerobak', id, 30, id === 'kopsus' ? 15000 : null),
    );

  // Bahan dihitung sepuluh hari lalu, lalu berkurang sendiri oleh penjualan contoh di bawah.
  const counted = new Date(now - 10 * 24 * H).toISOString();
  for (const [
    id,
    name,
    unit,
    packName,
    packSize,
    packPrice,
    minStock,
    left,
  ] of [
    [
      'bijikopi',
      'Biji kopi house blend',
      'gram',
      'bungkus',
      1000,
      180000,
      500,
      2000,
    ],
    ['susu', 'Susu segar', 'ml', 'karton', 1000, 21000, 2000, 3500],
    ['gula', 'Gula aren cair', 'ml', 'botol', 1000, 45000, 300, 1000],
    ['cup', 'Cup 16 oz', 'pcs', 'slop', 50, 40000, 50, 12],
    ['teh', 'Teh celup', 'pcs', 'kotak', 100, 30000, 20, null],
  ]) {
    seed[`ingredients/${id}`] = {
      id,
      name,
      unit,
      pack_name: packName,
      pack_size: packSize,
      pack_price: packPrice,
      min_stock: minStock,
    };
    if (left !== null)
      seed[`ingredient_moves/demo-${id}`] = {
        id: `demo-${id}`,
        ingredient_id: id,
        outlet_id: 'pusat',
        kind: 'hitung',
        quantity: left,
        expected: id === 'susu' ? 4300 : null,
        by: 'Admin',
        note: '',
        date: counted,
      };
  }
  const recipe = (id, ...items) => ({
    [`recipes/${id}`]: {
      id,
      items: items.map(([ingredientId, quantity]) => ({
        ingredient_id: ingredientId,
        quantity,
      })),
    },
  });
  Object.assign(
    seed,
    recipe('kopsus', ['bijikopi', 18], ['susu', 120], ['gula', 25], ['cup', 1]),
    recipe('latte', ['bijikopi', 18], ['susu', 180], ['cup', 1]),
  );

  // Dua minggu penjualan agar beranda dan laporan berisi.
  const stats = {};
  const pick = [
    ['kopsus', 1],
    ['latte', 2],
    ['nasgor', 1],
    ['cookies', 2],
    ['esteh', 2],
    ['matcha', 1],
    ['ricebowl', 1],
  ];
  for (let n = 0; n < 42; n++) {
    const at = now - (n * 8 + 2) * H;
    const outlet = n % 3 === 2 ? 'gerobak' : 'pusat';
    const lines = [pick[n % 7], pick[(n + 3) % 7]].filter(
      ([id]) => seed[`outlet_products/${outlet}_${id}`],
    );
    if (!lines.length) lines.push(['americano', 2]);
    const items = lines.map(([id, quantity]) => {
      const p = seed[`products/${id}`];
      return {
        product_id: id,
        product_name: p.name,
        quantity,
        price: p.price,
        hpp: p.hpp,
        subtotal: p.price * quantity,
        discount_type: null,
        discount_value: 0,
        discount_amount: 0,
        selected_variants: [],
        notes: null,
        track_stock: true,
      };
    });
    const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
    const channel =
      outlet === 'pusat' && n % 5 === 0
        ? n % 2
          ? 'grabfood'
          : 'gofood'
        : null;
    const discount = !channel && n % 6 === 1 ? 5000 : 0;
    const tax = channel ? 0 : Math.round((subtotal - discount) / 10);
    const commission = channel ? Math.round(subtotal / 5) : 0;
    const total = subtotal - discount + tax;
    const profit =
      items.reduce((s, i) => s + i.subtotal - i.hpp * i.quantity, 0) -
      discount -
      commission;
    const method = channel
      ? `channel:${channel}`
      : ['tunai', 'qris', 'bca'][n % 3];
    const date = new Date(at).toISOString();
    const status = n % 14 === 13 ? 'batal' : 'lunas';
    const business = day(at);
    seed[`transactions/demo-${n}`] = {
      id: `demo-${n}`,
      outlet_id: outlet,
      outlet_name: seed[`outlets/${outlet}`].name,
      business_date: business,
      revision: 1,
      status,
      total,
      subtotal,
      tax_amount: tax,
      channel,
      channel_ref: channel ? `F-${1000 + n}` : null,
      channel_commission: commission,
      profit,
      date,
      closed_at: date,
      receipt_number: `${seed[`outlets/${outlet}`].code}-${business.replaceAll('-', '').slice(2)}-DEMO-${String(n + 1).padStart(4, '0')}`,
      items,
      discount_type: discount ? 'nominal' : null,
      discount_value: discount,
      discount_amount: discount,
      voucher_code: discount && n % 4 ? 'KOPI5' : null,
      payment_method_id: method,
      payment_amount: total,
      change: 0,
      payments: [
        {
          method_id: method,
          method_name: channel
            ? { gofood: 'GoFood', grabfood: 'GrabFood' }[channel]
            : seed[`payment_methods/${method}`].name,
          amount: total,
          date,
        },
      ],
      customer_name: ['Sari', 'Budi', null][n % 3],
      table_number: n % 2 ? 'Bawa Pulang' : 'Lantai 1 - 2',
      cashier_name: 'Kasir Pusat',
      cashier_id: 'kasir',
      kitchen_status: outlet === 'pusat' ? 'diantarkan' : null,
      ...(status === 'batal'
        ? { void_reason: 'Salah pesan', voided_by: 'Admin', voided_at: date }
        : {}),
    };
    const key = `daily_stats/${outlet}_${business}`;
    const sum = (stats[key] ??= {
      outlet_id: outlet,
      date: business,
      total: 0,
      profit: 0,
      count: 0,
      void_count: 0,
    });
    if (status === 'lunas') {
      sum.total += total;
      sum.profit += profit;
      sum.count++;
    } else sum.void_count++;
  }
  return Object.assign(seed, stats);
}

export const DEMO_ACCOUNTS = [
  {
    uid: 'owner',
    username: 'owner',
    name: 'Pemilik',
    role: 'owner',
    outlets: [],
  },
  {
    uid: 'admin',
    username: 'admin',
    name: 'Admin',
    role: 'admin',
    outlets: [],
  },
  {
    uid: 'kasir',
    username: 'kasir1',
    name: 'Kasir Pusat',
    role: 'kasir',
    outlets: ['pusat', 'gerobak'],
  },
  {
    uid: 'gerobak',
    username: 'gerobak1',
    name: 'Kasir Gerobak',
    role: 'kasir',
    outlets: ['gerobak'],
  },
  {
    uid: 'dapur',
    username: 'dapur1',
    name: 'Dapur Pusat',
    role: 'dapur',
    outlets: ['pusat'],
  },
];
