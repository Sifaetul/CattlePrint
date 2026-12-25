export const demoCattle = [
  {
    cow_id: 'DEMO-01',
    farm_id: 'demo-farm',
    color: 'Brown',
    thumbnail_url: '/demo/demo-01.jpg',
    profileComplete: true,
    cloudSynced: false,
    photoHashes: [
      '6612a7a600141111131b39936a3a79081f7c23dfebf8e744811083fdeea6191c',
      'e079f92a9b76a80f9c9ceb0d18ab682d87876e11e4245fbee2fb01badd46d243',
    ],
  },
  {
    cow_id: 'DEMO-02',
    farm_id: 'demo-farm',
    color: 'Light gray',
    thumbnail_url: '/demo/demo-02.jpg',
    profileComplete: true,
    cloudSynced: false,
    photoHashes: [
      '7d78548ee7574f8a8f3de415cec5b8af02f8abc6af13fabce1958fa0187b96eb',
      '5b9d7799dd14efb40826da4830220fedb3b2432882a90896e2e5e1990ca2acc6',
    ],
  },
];

export const demoFarm = { id: 'demo-farm', name: 'Demo herd' };

export async function findDemoPhoto(file, cattle = demoCattle) {
  if (!file?.size) return null;
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  const fingerprint = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  return cattle.find((cow) => cow.photoHashes?.includes(fingerprint)) ?? null;
}
