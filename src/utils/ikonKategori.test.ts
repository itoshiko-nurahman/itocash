import { describe, expect, it } from 'vitest'
import { createDefaultKategori } from '@/db/seed'
import { IKON_KATEGORI } from '@/utils/ikonKategori'

describe('ikon kategori', () => {
  it('setiap kategori bawaan punya ikon', () => {
    const tanpaIkon = createDefaultKategori().filter((k) => !IKON_KATEGORI[k.ikon])
    expect(tanpaIkon.map((k) => `${k.nama}: ${k.ikon}`)).toEqual([])
  })
})
