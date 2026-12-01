export const cvTemplates = {
  routeLabel: 'Mẫu CV',
  hero: {
    inventoryLabel: '03 mẫu dựng sẵn · CV builder có xuất PDF',
    title: 'Tạo CV từ mẫu chuẩn tuyển dụng',
    description:
      'Chọn mẫu đang hỗ trợ trong builder, chỉnh nội dung theo hồ sơ của bạn và xuất PDF khi sẵn sàng ứng tuyển.',
    primaryAction: 'Bắt đầu với mẫu CV',
    secondaryAction: 'Xem danh sách mẫu',
  },
  stats: {
    readyTemplates: '{{count}} mẫu sẵn sàng',
    categoryGroups: '{{count}} nhóm ngành',
    exportReady: 'Xuất PDF trong builder',
  },
  filters: {
    label: 'Lọc mẫu CV theo nhóm ngành',
    countLabel: '{{count}} mẫu',
    searchPlaceholder: 'Tìm mẫu CV theo tên hoặc phong cách...',
    reset: 'Đặt lại bộ lọc',
    emptyTitle: 'Chưa có mẫu phù hợp',
    emptyDescription: 'Thử chọn “Tất cả” hoặc đổi từ khóa tìm kiếm.',
  },
  categories: {
    all: 'Tất cả',
    it: 'Công nghệ thông tin',
    marketing: 'Marketing / PR',
    sales: 'Kinh doanh / Bán hàng',
    hr: 'Nhân sự / Hành chính',
  },
  card: {
    readyLabel: 'Đang dùng được',
    categoriesLabel: 'Phù hợp',
    useTemplate: 'Dùng mẫu này',
    previewAlt: 'Xem trước mẫu CV {{name}}',
  },
  templateReplaceDialog: {
    title: 'Thay mẫu CV?',
    description: 'Mẫu mới sẽ thay thế toàn bộ nội dung hiện tại trong bản thiết kế.',
    templateLabel: 'Mẫu sắp áp dụng',
    cancel: 'Hủy',
    confirm: 'Áp dụng mẫu',
  },
  notes: {
    title: 'Flow hiện tại',
    items: [
      'Dữ liệu nhập trong builder được giữ khi đổi tab cấu hình.',
      'Các mẫu Professional, Minimal và Modern đều có renderer thật và dùng được ngay.',
      'Các mẫu mới sẽ bật nút dùng khi có renderer tương ứng.',
    ],
  },
  upcoming: {
    title: 'Đang chuẩn bị',
    description: 'Các layout dưới đây chỉ là định hướng UI, chưa mở nút dùng mẫu để tránh dẫn sai vào builder.',
    badge: 'Sắp ra mắt',
    items: [
      {
        name: 'Minimal ATS',
        description: 'Một cột, ít màu, ưu tiên đọc nhanh qua hệ thống ATS.',
        category: 'IT / Operations',
      },
      {
        name: 'Portfolio Focus',
        description: 'Dành cho ứng viên cần đưa dự án và thành tựu lên trước.',
        category: 'Marketing / Product',
      },
      {
        name: 'Graduate Start',
        description: 'Nhẹ, rõ học vấn và hoạt động cho ứng viên mới đi làm.',
        category: 'Entry level',
      },
    ],
  },
}
