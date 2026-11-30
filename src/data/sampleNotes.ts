import { Note } from '../types/note';

/**
 * Dữ liệu 6 ghi chú mẫu khởi tạo sẵn cho lần chạy đầu tiên (mỗi môn học 2 ghi chú).
 */
export const SAMPLE_NOTES: Note[] = [
  {
    id: 'sample-1',
    ngay: '2026-11-19',
    gio: '08:30',
    monHoc: 'ITI102',
    tieuDe: 'Nộp Lab 6',
    noiDung: 'Vẽ giao diện ghi chú bằng Draw.io và chạy flow Power Automate.',
    quanTrong: true,
    luuTru: false,
  },
  {
    id: 'sample-2',
    ngay: '2026-11-19',
    gio: '14:00',
    monHoc: 'COM108',
    tieuDe: 'Assignment giai đoạn 1',
    noiDung: 'Hoàn thiện menu và các hàm Y2.1 – Y2.4 trong Dev-C++.',
    quanTrong: false,
    luuTru: false,
  },
  {
    id: 'sample-3',
    ngay: '2026-11-18',
    gio: '20:15',
    monHoc: 'COM109',
    tieuDe: 'Ôn tập chương AI',
    noiDung: 'Đọc lại slide về prompt và công cụ AI, ghi ví dụ minh họa.',
    quanTrong: false,
    luuTru: false,
  },
  {
    id: 'sample-4',
    ngay: '2026-11-18',
    gio: '09:45',
    monHoc: 'ITI102',
    tieuDe: 'Assignment giai đoạn 2',
    noiDung:
      'Làm cá nhân: phát triển app quản lý ghi chú từ thư viện số ở giai đoạn 1.',
    quanTrong: false,
    luuTru: false,
  },
  {
    id: 'sample-5',
    ngay: '2026-11-17',
    gio: '16:30',
    monHoc: 'COM108',
    tieuDe: 'Ôn vòng lặp và hàm',
    noiDung: 'Làm lại bài tập for, while và hàm có tham số.',
    quanTrong: false,
    luuTru: false,
  },
  {
    id: 'sample-6',
    ngay: '2026-11-16',
    gio: '10:00',
    monHoc: 'COM109',
    tieuDe: 'Cập nhật thư viện số',
    noiDung: 'Thêm tài liệu môn vào Gemini Notebook.',
    quanTrong: false,
    luuTru: false,
  },
];
