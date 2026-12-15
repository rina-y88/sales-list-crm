export type HeatRank = "S" | "A" | "B" | "C" | "D";

export const HEAT_RANKS: { value: HeatRank; label: string; color: string }[] = [
  { value: "S", label: "S 激アツ", color: "bg-red-500 text-white" },
  { value: "A", label: "A アツい", color: "bg-orange-400 text-white" },
  { value: "B", label: "B 普通",   color: "bg-yellow-400 text-slate-800" },
  { value: "C", label: "C 様子見", color: "bg-blue-300 text-slate-800" },
  { value: "D", label: "D 冷たい", color: "bg-slate-200 text-slate-500" },
];

// ステータスは DB 管理のため string に変更（フォールバック定数は下記）
export type LeadStatus = string;

export type CallResult =
  | "折TELあり"
  | "アポOK"
  | "訪問済"
  | "受注"
  | "失注"
  | "NG"
  | "不在"
  | "担当不在"
  | "留守電"
  | "番号不明"
  | "その他";

export type OutreachChannel = "email" | "form" | "dm";

export const OUTREACH_CHANNELS: { value: OutreachChannel; label: string }[] = [
  { value: "email", label: "メール" },
  { value: "form", label: "フォーム" },
  { value: "dm", label: "DM" },
];

export const PRIMARY_CHANNELS = [
  "テレアポ",
  "フォーム",
  "メール",
  "DM",
] as const;

export type PrimaryChannel = (typeof PRIMARY_CHANNELS)[number];

/** メールアドレスの取得元（特定電子メール法：公表アドレス等の確認用） */
export type EmailSource =
  | "business_card"
  | "public_website"
  | "contact_form"
  | "inquiry"
  | "other";

export const EMAIL_SOURCES: { value: EmailSource; label: string }[] = [
  { value: "business_card", label: "名刺交換" },
  { value: "public_website", label: "Webサイトで公表" },
  { value: "contact_form", label: "問い合わせフォーム" },
  { value: "inquiry", label: "先方からの問い合わせ" },
  { value: "other", label: "その他" },
];

export interface Lead {
  id: string;
  customer_no: number | null;
  created_at: string;
  updated_at: string;
  company_name: string;
  representative_name: string | null;
  position: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  contact_form_url: string | null;
  google_maps_url: string | null;
  instagram_url: string | null;
  prefecture: string | null;
  address: string | null;
  industry: string | null;
  status: LeadStatus;
  heat_rank: HeatRank | null;
  primary_channel: string | null;
  recall_date: string | null;
  recall_time: string | null;
  next_action_date: string | null;
  next_action_note: string | null;
  list_name: string | null;
  assigned_to: string | null;
  notes: string | null;
  email_source: EmailSource | null;
  ad_refusal: boolean;
  /** 営業お断りの根拠（019 未実行の環境では列がない） */
  ad_refusal_note?: string | null;
  opted_out_at: string | null;
  email_source_note: string | null;
}

export interface CallLog {
  id: string;
  created_at: string;
  lead_id: string;
  occurred_at: string;
  start_time: string | null;
  end_time: string | null;
  staff_name: string | null;
  result: string | null;
  category: string | null;
  memo: string | null;
  duration_minutes: number | null;
  rep_hit: boolean;
  recording_path: string | null;
  transcript: string | null;
  recording_duration_sec: number | null;
  transcript_status: "none" | "processing" | "done" | "error";
}

export interface OutreachLog {
  id: string;
  created_at: string;
  lead_id: string;
  channel: OutreachChannel;
  sent_at: string;
  staff_name: string | null;
  subject: string | null;
  body: string | null;
  reply_received: boolean;
  reply_content: string | null;
  result: string | null;
  memo: string | null;
  draft_id?: string | null;
}

/** AI下書きの入口：pisca＝工務店向けWeb診断、miseshirube＝店舗向け口コミサービス */
export type DraftEntry = "pisca" | "miseshirube";
export type DraftChannel = "email" | "form";
export type DraftStatus = "draft" | "approved" | "discarded";

export const DRAFT_ENTRY_LABEL: Record<DraftEntry, string> = {
  pisca: "Web健康診断",
  miseshirube: "みせしるべ",
};

export interface DraftObservation {
  fact: string;
  source_url: string;
}

export interface OutreachDraft {
  id: string;
  created_at: string;
  updated_at: string;
  lead_id: string;
  step: number;
  entry: DraftEntry;
  channel: DraftChannel;
  subject: string | null;
  body: string | null;
  observations: DraftObservation[];
  status: DraftStatus;
  model: string | null;
  error: string | null;
}

export interface LeadWithCallLogs extends Lead {
  call_logs: CallLog[];
}

export interface LeadWithRelations extends Lead {
  call_logs: CallLog[];
  outreach_logs: OutreachLog[];
}

export interface NegotiationLog {
  id: string;
  created_at: string;
  lead_id: string;
  occurred_at: string;
  staff_name: string | null;
  content: string | null;
  next_action: string | null;
  next_date: string | null;
  proposed_amount: number | null;
  drive_url: string | null;       // 録音・動画
  proposal_url: string | null;    // 提案資料
  notebook_lm_url: string | null; // NotebookLM
  memo: string | null;
}

export interface ContractLog {
  id: string;
  created_at: string;
  lead_id: string;
  log_type: "contract" | "followup";
  occurred_at: string;
  staff_name: string | null;
  content: string | null;
  contract_amount: number | null;
  product_name: string | null;
  next_follow_date: string | null;
  drive_url: string | null;
  memo: string | null;
}

export interface LeadsSearchParams {
  company_name?: string;
  phone?: string;
  prefecture?: string;
  status?: string;
  industry?: string;
  list_name?: string;
  show_archived?: boolean;
  page?: number;
  per_page?: number;
  sort_by?: keyof Lead;
  sort_order?: "asc" | "desc";
}

export interface ListSummary {
  list_name: string;
  count: number;
  latest_updated: string;
}

export interface ImportLog {
  id: string;
  created_at: string;
  source_type: "standard" | "octoparse";
  file_name: string | null;
  total_raw: number;
  csv_dupes: number;
  processed: number;
  inserted: number;
  db_dupes: number;
  rank_a: number;
  rank_b: number;
  rank_c: number;
  rank_a_inserted: number;
  rank_b_inserted: number;
  rank_c_inserted: number;
  site_fetched: number;
  list_names: string[];
  imported_by: string | null;
}

export const PREFECTURES = [
  "北海道","青森県","岩手県","宮城県","秋田県","山形県","福島県",
  "茨城県","栃木県","群馬県","埼玉県","千葉県","東京都","神奈川県",
  "新潟県","富山県","石川県","福井県","山梨県","長野県",
  "岐阜県","静岡県","愛知県","三重県",
  "滋賀県","京都府","大阪府","兵庫県","奈良県","和歌山県",
  "鳥取県","島根県","岡山県","広島県","山口県",
  "徳島県","香川県","愛媛県","高知県",
  "福岡県","佐賀県","長崎県","熊本県","大分県","宮崎県","鹿児島県","沖縄県",
] as const;

// フォールバック（DB未接続時に使用）
export const LEAD_STATUSES: LeadStatus[] = [
  "未対応","架電済み","不在","担当者不在","資料送付",
  "フォーム送信済み","メール送信済み","DM送信済み",
  "返信あり","興味あり","追客中","商談化","受注","失注","対象外",
  "アプローチ中","保留","商談中","成約","代表NG",
];

/** アウトリーチ送信時に自動設定するステータス */
export const OUTREACH_STATUS_BY_CHANNEL: Record<OutreachChannel, LeadStatus> = {
  email: "メール送信済み",
  form: "フォーム送信済み",
  dm: "DM送信済み",
};

export const CALL_RESULTS: CallResult[] = [
  "折TELあり","アポOK","訪問済","受注","失注",
  "NG","不在","担当不在","留守電","番号不明","その他",
];
