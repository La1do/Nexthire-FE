import type { Locale } from '../../../i18n/types';

export type CvTemplateUiMessages = {
  catalog: {
    loadingTitle: string;
    loadingDescription: string;
    errorTitle: string;
    errorDescription: string;
    retry: string;
    builtInFallbackNotice: string;
  };
  builder: {
    panelTitle: string;
    panelDescription: string;
    loadingTemplates: string;
    loadTemplatesErrorTitle: string;
    loadTemplatesErrorDescription: string;
    retry: string;
    presetLoading: string;
    presetNotFoundTitle: string;
    presetNotFoundDescription: string;
    presetErrorTitle: string;
    presetErrorDescription: string;
    backToTemplates: string;
    dismiss: string;
  };
  adminStarters: {
    title: string;
    description: string;
    blankName: string;
    blankDescription: string;
    draftHint: string;
  };
};

const MESSAGES: Record<Locale, CvTemplateUiMessages> = {
  vi: {
    catalog: {
      loadingTitle: 'Đang tải danh sách mẫu CV',
      loadingDescription: 'Đang đồng bộ các mẫu CV hiện có từ hệ thống.',
      errorTitle: 'Không tải được danh sách mẫu CV',
      errorDescription:
        'Kết nối tới máy chủ bị gián đoạn hoặc gặp lỗi. Vui lòng thử lại để tải danh sách mẫu mới nhất.',
      retry: 'Thử lại',
      builtInFallbackNotice:
        'Chưa có mẫu công khai từ máy chủ. Đang hiển thị 3 mẫu dựng sẵn (Professional, Minimal, Modern) để bạn dùng ngay trong builder.',
    },
    builder: {
      panelTitle: 'Mẫu CV',
      panelDescription: 'Chọn một mẫu để bắt đầu, sau đó chỉnh sửa tự do.',
      loadingTemplates: 'Đang tải danh sách mẫu CV...',
      loadTemplatesErrorTitle: 'Không tải được danh sách mẫu',
      loadTemplatesErrorDescription:
        'Không thể lấy mẫu CV từ máy chủ. Vui lòng thử lại.',
      retry: 'Thử lại',
      presetLoading: 'Đang tải mẫu CV đã chọn...',
      presetNotFoundTitle: 'Không tìm thấy mẫu CV',
      presetNotFoundDescription:
        'Mẫu CV bạn chọn không tồn tại hoặc chưa được xuất bản.',
      presetErrorTitle: 'Không tải được mẫu CV đã chọn',
      presetErrorDescription:
        'Đã xảy ra lỗi khi tải mẫu từ máy chủ. Thử lại hoặc quay về thư viện mẫu.',
      backToTemplates: 'Về thư viện mẫu',
      dismiss: 'Đóng',
    },
    adminStarters: {
      title: 'Khởi tạo nhanh từ mẫu có sẵn',
      description:
        'Chọn mẫu trắng hoặc một trong 3 bố cục dựng sẵn để điền trước thông tin và Canvas JSON. Mẫu sẽ được lưu ở trạng thái bản nháp.',
      blankName: 'Mẫu trắng',
      blankDescription: 'Bắt đầu từ một trang A4 trống để tự dựng hoặc import từ PDF.',
      draftHint: 'Chỉ điền sẵn vào form tạo mới, không tự động xuất bản.',
    },
  },
  en: {
    catalog: {
      loadingTitle: 'Loading CV templates',
      loadingDescription: 'Fetching available CV templates from the server.',
      errorTitle: 'Could not load CV templates',
      errorDescription:
        'The server request failed or timed out. Retry to load the latest template catalog.',
      retry: 'Retry',
      builtInFallbackNotice:
        'No published server presets yet. Showing the 3 built-in templates (Professional, Minimal, Modern) ready to use in the builder.',
    },
    builder: {
      panelTitle: 'CV Templates',
      panelDescription: 'Pick a template to start, then customize every detail freely.',
      loadingTemplates: 'Loading CV templates...',
      loadTemplatesErrorTitle: 'Could not load templates',
      loadTemplatesErrorDescription:
        'Unable to fetch CV templates from the server. Please try again.',
      retry: 'Retry',
      presetLoading: 'Loading selected CV template...',
      presetNotFoundTitle: 'CV template not found',
      presetNotFoundDescription:
        'The requested CV template does not exist or is not published.',
      presetErrorTitle: 'Could not load selected CV template',
      presetErrorDescription:
        'An error occurred while loading this template from the server. Retry or return to the template catalog.',
      backToTemplates: 'Back to templates',
      dismiss: 'Dismiss',
    },
    adminStarters: {
      title: 'Start from a built-in starter',
      description:
        'Pick a blank page or one of the 3 built-in layouts to prefill fields and Canvas JSON. Saving uses the existing draft flow.',
      blankName: 'Blank canvas',
      blankDescription: 'Start with an empty A4 page to build manually or import via PDF.',
      draftHint: 'Prefills this draft form only — nothing is seeded or published automatically.',
    },
  },
  ja: {
    catalog: {
      loadingTitle: 'CVテンプレートを読み込み中',
      loadingDescription: 'サーバーから利用可能なテンプレートを取得しています。',
      errorTitle: 'CVテンプレートを読み込めませんでした',
      errorDescription:
        'サーバーへの接続に失敗したかエラーが発生しました。再試行して最新のテンプレート一覧を取得してください。',
      retry: '再試行',
      builtInFallbackNotice:
        '公開済みテンプレートがまだサーバーにないため、ビルダーですぐ使える標準テンプレート3種（Professional・Minimal・Modern）を表示しています。',
    },
    builder: {
      panelTitle: 'CVテンプレート',
      panelDescription: 'テンプレートを選んで開始し、自由にレイアウトを編集できます。',
      loadingTemplates: 'テンプレートを読み込み中...',
      loadTemplatesErrorTitle: 'テンプレートを読み込めません',
      loadTemplatesErrorDescription:
        'サーバーからCVテンプレートを取得できませんでした。再試行してください。',
      retry: '再試行',
      presetLoading: '選択したテンプレートを読み込み中...',
      presetNotFoundTitle: 'テンプレートが見つかりません',
      presetNotFoundDescription:
        '指定されたCVテンプレートは存在しないか、まだ公開されていません。',
      presetErrorTitle: 'テンプレートを読み込めませんでした',
      presetErrorDescription:
        'テンプレートの取得中にエラーが発生しました。再試行するかテンプレート一覧へ戻ってください。',
      backToTemplates: 'テンプレート一覧へ',
      dismiss: '閉じる',
    },
    adminStarters: {
      title: '標準テンプレートから開始',
      description:
        '白紙または3つの標準レイアウトから初期値とCanvas JSONを読み込みます。保存時は通常の下書きとして登録されます。',
      blankName: '白紙テンプレート',
      blankDescription: '空のA4ページから手動作成またはPDFインポートを行います。',
      draftHint: '新規作成フォームへの入力のみを行い、自動公開はされません。',
    },
  },
};

export function getCvTemplateUiMessages(locale: string): CvTemplateUiMessages {
  return MESSAGES[locale as Locale] ?? MESSAGES.vi;
}
