import React, { useState } from 'react';
import {
  X,
  PlusSquare,
  Printer,
  BarChart2,
  MessageSquare,
  CheckCircle,
  FolderOpen,
  QrCode,
  Calendar,
  Layers,
  Shield,
  ExternalLink
} from 'lucide-react';

interface InstructionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab?: (tab: any) => void;
}

export const InstructionModal: React.FC<InstructionModalProps> = ({
  isOpen,
  onClose,
  onNavigateTab
}) => {
  const [activeTopic, setActiveTopic] = useState<'input' | 'print' | 'laporan' | 'summary'>('input');

  if (!isOpen) return null;

  const topics = [
    {
      id: 'input' as const,
      label: 'Input Transaksi',
      icon: PlusSquare,
      color: 'teal'
    },
    {
      id: 'print' as const,
      label: 'Cetak Voucher',
      icon: Printer,
      color: 'blue'
    },
    {
      id: 'laporan' as const,
      label: 'Laporan Proyek',
      icon: BarChart2,
      color: 'purple'
    },
    {
      id: 'summary' as const,
      label: 'Summary Dept',
      icon: MessageSquare,
      color: 'emerald'
    }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#00204A] via-[#002B7F] to-[#00204A] text-white flex items-center justify-between flex-shrink-0">
          <div className="space-y-0.5">
            <span className="text-[10px] font-bold text-teal-300 uppercase tracking-widest block">
              PANDUAN OPERASIONAL CEPAT
            </span>
            <h3 className="text-base sm:text-lg font-bold flex items-center gap-2">
              <span>Instruksi Penggunaan Sistem GATE</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition"
            aria-label="Tutup panduan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Topic Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50/80 p-1.5 gap-1.5 overflow-x-auto no-scrollbar flex-shrink-0">
          {topics.map(t => {
            const Icon = t.icon;
            const isActive = activeTopic === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTopic(t.id)}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-[#00204A] shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-teal-600' : 'text-slate-400'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
          {activeTopic === 'input' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-teal-50/60 border border-teal-200/80 flex items-start gap-3">
                <PlusSquare className="w-5 h-5 text-teal-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-[#00204A]">Input Transaksi Cepat (3 Langkah)</h4>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    Dirancang agar input pengeluaran harian selesai dalam hitungan detik.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    1
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Isi 4 Kolom Inti</strong>
                    <span className="text-slate-600">
                      Pilih <strong>Kode Proyek</strong>, <strong>Tanggal</strong>, <strong>Nominal (IDR)</strong>, dan <strong>Keterangan Pengeluaran</strong>.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    2
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Pajak & Biaya Admin (Opsional)</strong>
                    <span className="text-slate-600">
                      Klik panel <strong>"+ Pajak & Biaya Admin (Opsional)"</strong> hanya jika transaksi memiliki PPN, PPh (23/21/4(2)), atau biaya admin bank.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    3
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Unggah, Scan, atau Susulkan Nota via Edit</strong>
                    <span className="text-slate-600">
                      Klik <strong>Pilih File</strong> atau <strong>Buka Scanner & PDF Studio</strong>, lalu tekan <strong>SUBMIT EXPENSE</strong>. Jika nota fisik baru ada belakangan, Anda dapat menyusulkan foto/PDF kapan saja lewat tombol <strong>Edit</strong> (termasuk setelah transaksi disetujui) tanpa mereset status approval.
                    </span>
                  </div>
                </div>
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('tambah');
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold transition flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <PlusSquare className="w-4 h-4 text-teal-300" />
                  <span>Buka Form Input Transaksi</span>
                </button>
              )}
            </div>
          )}

          {activeTopic === 'print' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 flex items-start gap-3">
                <Printer className="w-5 h-5 text-blue-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-[#00204A]">Cara Mencetak Voucher Resmi 2-in-1</h4>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    Format standar A5 resmi PT Geotekindo dilengkapi QR Code verifikasi approval.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    1
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Pilih Voucher yang Akan Dicetak</strong>
                    <span className="text-slate-600">
                      Buka menu <strong>Cetak Voucher</strong>, cari berdasarkan nomor BKK/BKM, nama vendor, atau proyek.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    2
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Pilih Opsi Cetak Standar atau 2-in-1</strong>
                    <span className="text-slate-600">
                      Gunakan tombol <strong>Cetak 2-in-1</strong> untuk menggabungkan voucher form A5 dengan pratinjau nota fisik dari Google Drive dalam satu dokumen cetak.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    3
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Verifikasi QR Code Log Approval</strong>
                    <span className="text-slate-600">
                      Setiap voucher mencantumkan QR Code otentik yang dapat di-scan dengan HP tanpa perlu login untuk memverifikasi keabsahan tanda tangan Site Manager &amp; Project Manager.
                    </span>
                  </div>
                </div>
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('cetak');
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold transition flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Printer className="w-4 h-4 text-teal-300" />
                  <span>Buka Menu Cetak Voucher</span>
                </button>
              )}
            </div>
          )}

          {activeTopic === 'laporan' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-200/80 flex items-start gap-3">
                <BarChart2 className="w-5 h-5 text-purple-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-[#00204A]">Cara Filter Laporan & Analitik Biaya</h4>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    Rekapitulasi realisasi anggaran per proyek dan periode waktu tertentu.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    1
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Filter Berdasarkan Proyek</strong>
                    <span className="text-slate-600">
                      Gunakan dropdown proyek untuk memilih <strong>Semua Proyek</strong> atau proyek spesifik (misal: <strong>26IN04</strong>, <strong>22IN06</strong>).
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    2
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Pilih Rentang Tanggal atau Preset Cepat</strong>
                    <span className="text-slate-600">
                      Pilih tanggal mulai & selesai, atau klik preset cepat seperti <strong>Bulan Ini</strong>, <strong>Bulan Lalu</strong>, atau <strong>30 Hari Terakhir</strong>.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    3
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Pantau Rincian 9 Kategori Biaya</strong>
                    <span className="text-slate-600">
                      Sistem menampilkan persentase dan total rupiah riil per pos pengeluaran secara terstruktur tanpa ada kategori yang tertukar.
                    </span>
                  </div>
                </div>
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('laporan');
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold transition flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <BarChart2 className="w-4 h-4 text-teal-300" />
                  <span>Buka Laporan Proyek</span>
                </button>
              )}
            </div>
          )}

          {activeTopic === 'summary' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 flex items-start gap-3">
                <MessageSquare className="w-5 h-5 text-emerald-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-[#00204A]">Melihat Ringkasan Finansial Departemen</h4>
                  <p className="text-slate-600 leading-relaxed text-[11px]">
                    Analisis belanja per departemen (SHE, Sipil, Mekanik, HRD, dsb.) dengan privasi hak akses yang aman.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    1
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Hak Akses Otomatis Sesuai Departemen</strong>
                    <span className="text-slate-600">
                      Pengguna umum hanya melihat ringkasan departemennya sendiri. Project Manager, Site Manager, dan Finance memiliki akses seluruh departemen.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    2
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Filter Proyek & Periode Aktif</strong>
                    <span className="text-slate-600">
                      Gunakan filter proyek dan tanggal di bagian atas untuk mempersempit analisis keuangan yang ingin Anda evaluasi.
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-[#00204A] text-teal-300 font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                    3
                  </span>
                  <div>
                    <strong className="text-slate-900 block">Klik Pertanyaan Cepat atau Pos Kategori</strong>
                    <span className="text-slate-600">
                      Klik tombol pos biaya (misal: <em>Meals & Staff Welfare</em>) atau pertanyaan cepat untuk langsung mendapatkan audit transaksi instan.
                    </span>
                  </div>
                </div>
              </div>

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('tanya_summary');
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#00204A] hover:bg-[#002B7F] text-white font-bold transition flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <MessageSquare className="w-4 h-4 text-teal-300" />
                  <span>Buka Ringkasan Finansial</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between flex-shrink-0">
          <span className="text-[11px] text-slate-500">
            Sistem Finansial Kas Kecil GATE · PT Geotekindo
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition"
          >
            Tutup Panduan
          </button>
        </div>
      </div>
    </div>
  );
};
