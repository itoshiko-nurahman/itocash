import { createRouter, createWebHashHistory } from 'vue-router'
import BerandaView from '@/views/BerandaView.vue'
import RiwayatView from '@/views/RiwayatView.vue'
import StatistikView from '@/views/StatistikView.vue'
import AnggaranView from '@/views/AnggaranView.vue'
import DompetView from '@/views/DompetView.vue'
import TargetTabunganView from '@/views/TargetTabunganView.vue'
import PengaturanView from '@/views/PengaturanView.vue'

// Menggunakan Hash History agar refresh halaman di GitHub Pages tidak pernah menghasilkan 404
const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'beranda', component: BerandaView, meta: { title: 'Beranda' } },
    { path: '/riwayat', name: 'riwayat', component: RiwayatView, meta: { title: 'Riwayat' } },
    { path: '/statistik', name: 'statistik', component: StatistikView, meta: { title: 'Statistik' } },
    { path: '/anggaran', name: 'anggaran', component: AnggaranView, meta: { title: 'Anggaran' } },
    { path: '/dompet', name: 'dompet', component: DompetView, meta: { title: 'Dompet' } },
    {
      path: '/target-tabungan',
      name: 'target-tabungan',
      component: TargetTabunganView,
      meta: { title: 'Target Tabungan' },
    },
    { path: '/pengaturan', name: 'pengaturan', component: PengaturanView, meta: { title: 'Pengaturan' } },
  ],
})

export default router
