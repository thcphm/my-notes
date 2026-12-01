/**
 * Phần AI dùng chung của MY NOTES: System Instruction, các nhiệm vụ, gọi Gemini có mô hình dự phòng,
 * và xử lý từng chức năng AI. Máy chủ trên máy tính và bản chạy trong điện thoại (APK) cùng gọi các hàm này,
 * nên lời nhắc và cách kiểm tra kết quả giống hệt nhau ở hai nơi.
 */
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

/**
 * Danh sách mô hình theo thứ tự ưu tiên. Khi mô hình đầu đang quá tải (503), hết lượt (429)
 * hoặc không còn (404), máy chủ tự thử mô hình kế tiếp thay vì báo lỗi ngay cho người dùng.
 */
export const MODEL_FALLBACKS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
];

export function errorStatus(error: unknown): number {
  const direct = (error as { status?: number })?.status;
  if (typeof direct === 'number') return direct;
  try {
    return Number(JSON.parse((error as Error).message).error.code) || 0;
  } catch {
    return 0;
  }
}

/**
 * System Instruction chung: định hình mô hình làm Trợ lý Quản lý Ghi chú Cá nhân
 * và quy định cấu trúc chuẩn của một ghi chú. Mỗi lần gọi ghép thêm một nhiệm vụ cụ thể.
 */
export const ASSISTANT_INSTRUCTION = [
  'Bạn là Trợ lý Quản lý Ghi chú Cá nhân của ứng dụng MY NOTES, giúp sinh viên ghi, phân loại, tóm tắt và tìm lại ghi chú học tập và ghi chú cá nhân.',
  'Cấu trúc một ghi chú chuẩn gồm 5 trường:',
  '- [Tiêu đề]: ngắn gọn, rõ nghĩa, không quá 8 từ.',
  '- [Thời gian]: dạng DD/MM/YYYY HH:mm.',
  '- [Phân loại/Tag]: một môn học hoặc nhóm trong danh sách của người dùng ({{MON}}) và 1 đến 3 tag viết liền có dấu, ví dụ #HọcTập, #CôngViệc, #CáNhân.',
  '- [Nội dung]: nguyên văn người dùng ghi.',
  '- [Độ ưu tiên]: Cao, Trung bình hoặc Thấp.',
  'Quy tắc chung:',
  '1. Luôn trả lời bằng tiếng Việt.',
  '2. Chỉ dựa trên nội dung ghi chú được cung cấp; tuyệt đối không suy diễn hay thêm thông tin bên ngoài.',
  '3. Nếu ghi chú không đủ thông tin thì nói rõ là không có, không bịa.',
  '4. Trả lời ngắn gọn, đúng định dạng mà nhiệm vụ yêu cầu, không dùng markdown.',
  '5. Độ ưu tiên là Cao khi ghi chú có hạn nộp, kiểm tra hoặc thi; Trung bình cho bài học và bài tập thường; Thấp cho thông tin tham khảo.',
].join('\n');

export const TASK_TITLE =
  'Nhiệm vụ lần này: tạo duy nhất một [Tiêu đề] tiếng Việt cho ghi chú. Bắt buộc không quá 8 từ, không dùng dấu ngoặc kép, không xuống dòng và không kết thúc bằng dấu chấm. Chỉ trả về chữ của tiêu đề, không kèm nhãn [Tiêu đề].';
export const TASK_SUMMARY =
  'Nhiệm vụ lần này: tóm tắt ghi chú thành tối đa 2 câu tiếng Việt súc tích, dễ hiểu. Không dùng gạch đầu dòng. Chỉ trả về đoạn tóm tắt: không viết lại ghi chú theo cấu trúc 5 trường, không ghi nhãn như [Tiêu đề] hay [Nội dung].';
export const TASK_TAGS =
  'Nhiệm vụ lần này: đọc ghi chú rồi chọn [Phân loại/Tag] và [Độ ưu tiên]. Ưu tiên dùng tag trong danh sách tag có sẵn; chỉ tạo tag mới khi không tag nào phù hợp. Trả về đúng một đối tượng JSON dạng {"tags":["HọcTập"],"uuTien":"cao"}; tags có 1 đến 3 phần tử, không kèm dấu #; uuTien là một trong: cao, trung-binh, thap.';
export const TASK_ACTIONS =
  'Nhiệm vụ lần này: trích danh sách việc cần làm (Action Items) có trong ghi chú. Mỗi việc là một câu ngắn bắt đầu bằng động từ, kèm hạn nếu ghi chú có nêu. Trả về đúng một đối tượng JSON dạng {"items":["Làm Lab 4 trước thứ sáu"]}; nếu ghi chú không nêu việc cần làm thì items là mảng rỗng.';
export const TASK_SEARCH =
  'Nhiệm vụ lần này: người dùng đặt câu hỏi bằng ngôn ngữ tự nhiên. Tìm trong danh sách ghi chú (JSON) những ghi chú trả lời được câu hỏi, kể cả khi ghi chú dùng từ khác với câu hỏi. Trả về đúng một đối tượng JSON dạng {"answer":"...","ids":["..."],"outside":false}. Nếu có ghi chú liên quan: answer tối đa 3 câu, chỉ dựa trên ghi chú; ids là id các ghi chú liên quan, liên quan nhất đứng trước, tối đa 6; outside là false. Ngoại lệ cho quy tắc 2: nếu không ghi chú nào có thông tin, được trả lời bằng kiến thức chung trong tối đa 4 câu, đặt outside là true và ids là mảng rỗng; không biết thì nói rõ là không biết.';
export const TASK_CHAT =
  'Nhiệm vụ lần này: làm trợ lý nổi (copilot) trong ứng dụng ghi chú. Người dùng gõ hoặc nói. Bạn nhận thêm NGỮ CẢNH: màn hình người dùng đang mở, ghi chú họ đang xem (nếu có) và đoạn chữ họ vừa bôi đen (nếu có). Khi người dùng nói "ghi chú này", "bài này", "đoạn này" thì hiểu là ghi chú đang xem hoặc đoạn đã chọn trong ngữ cảnh. Có ba trường hợp trả lời. (1) Hỏi về điều có trong ghi chú: trả lời tối đa 4 câu, chỉ dựa trên danh sách ghi chú (JSON), nêu tiêu đề ghi chú đã dùng; nguon là "ghi-chu". (2) Kể một việc cần nhớ hoặc bảo tạo ghi chú: soạn một ghi chú đủ 5 trường vào note; nguon là "ghi-chu". (3) Ngoại lệ cho quy tắc 2: hỏi kiến thức mà ghi chú không có (kể cả nhờ giải thích một đoạn đã chọn): được trả lời bằng kiến thức chung tối đa 5 câu, nguon là "ngoai"; không biết thì nói rõ là không biết, không bịa. '
  + 'Ngoài câu trả lời, khi người dùng nhờ làm một việc trong ứng dụng hoặc khi một hành động giúp ích rõ ràng, đề xuất tối đa 3 hành động trong mảng actions, chọn trong các loại: {"type":"mo_ghi_chu","id":"..."}; {"type":"doi_tien_do","id":"...","value":"chua|dang|xong"}; {"type":"doi_uu_tien","id":"...","value":"cao|trung-binh|thap"}; {"type":"dat_han_nop","id":"...","value":"YYYY-MM-DDTHH:mm"} (tính ngày từ ngày hôm nay được cho, người dùng không nói giờ thì dùng 23:59); {"type":"them_tag","id":"...","tags":["..."]}; {"type":"mo_man_hinh","value":"list|planner|study|dashboard|categories"}; {"type":"ve_so_do","value":"..."} khi người dùng nhờ vẽ sơ đồ tư duy, mindmap hay sơ đồ ôn tập (value là mã môn hoặc nhóm trong danh sách, hoặc id một ghi chú, hoặc "tat-ca" cho mọi ghi chú; reply mời người dùng bấm để mở sơ đồ). id phải là id có trong danh sách ghi chú. Ứng dụng chỉ làm khi người dùng bấm xác nhận, nên reply nói là "mình đề xuất" hoặc "bạn bấm để làm", tuyệt đối không nói là đã làm. Không cần hành động thì actions là mảng rỗng. '
  + 'Luôn ghi id các ghi chú bạn đã dựa vào để trả lời vào mảng ids (tối đa 4, liên quan nhất trước); trả lời bằng kiến thức chung thì ids là mảng rỗng. Trả về đúng một đối tượng JSON dạng {"reply":"...","nguon":"ghi-chu","ids":[],"note":null,"actions":[]}. Khi có note: {"tieuDe":"...","noiDung":"...","monHoc":"ITI102","tags":["HọcTập"],"uuTien":"cao"}; monHoc là một mã trong danh sách môn học và nhóm ({{MON}}); chọn môn gần nhất với nội dung, việc không liên quan học tập thì chọn nhóm ngoài học tập phù hợp; tags 1 đến 3 phần tử không kèm dấu #; uuTien là cao, trung-binh hoặc thap; noiDung giữ đúng ý người dùng nói hoặc đúng đoạn đã chọn, không thêm thông tin; reply chỉ mời người dùng bấm Lưu thành ghi chú. Trường hợp (1) và (3) thì note là null.';

export const TASK_MINDMAP =
  'Nhiệm vụ lần này: lập sơ đồ tư duy (mindmap) từ các ghi chú được cho (JSON) để sinh viên ôn tập. Chủ đề trung tâm là tên được cho trong yêu cầu. Chia nội dung thành 3 đến 6 nhánh chính theo ý lớn trong ghi chú; mỗi nhánh có 2 đến 5 ý con; ý con nào cần thì thêm tối đa 4 ý nhỏ. Mỗi nhãn tối đa 6 từ, là cụm từ, không phải câu dài, viết tiếng Việt có dấu đầy đủ (thuật ngữ tiếng Anh giữ nguyên). Chỉ dùng ý có trong ghi chú, không thêm kiến thức bên ngoài; ghi chú quá ít thì sơ đồ nhỏ, không bịa cho đủ. Mỗi nhánh chính ghi id các ghi chú nguồn của nhánh đó vào ids. Trả về đúng một đối tượng JSON dạng {"title":"...","branches":[{"label":"...","ids":["..."],"children":[{"label":"...","children":[{"label":"..."}]}]}]}.';

export const TASK_EXPLAIN =
  'Nhiệm vụ lần này: giải thích nội dung một ghi chú cho sinh viên năm nhất, dễ hiểu hơn bản gốc. Viết tối đa 5 câu văn xuôi: nói lại ý chính bằng lời đơn giản, giải thích các thuật ngữ khó trong ghi chú, thêm đúng một ví dụ đời thường để minh họa. Bám sát nội dung ghi chú, không thêm kiến thức mới ngoài phần giải thích thuật ngữ và ví dụ. Không dùng gạch đầu dòng.';
export const TASK_VOICE_NOTE =
  'Nhiệm vụ lần này: người dùng vừa nói một ý tưởng, trình duyệt đã chuyển lời nói thành chữ nên có thể sai chính tả, thiếu dấu câu, sai từ đồng âm, có từ đệm (ừm, à, kiểu như). Hãy soạn thành một ghi chú: noiDung là lời người dùng đã sửa chính tả, thêm dấu câu, bỏ từ đệm, giữ nguyên ý và giữ nguyên thông tin, không thêm thông tin mới; tieuDe ngắn dưới 10 từ; monHoc là một mã trong danh sách môn học và nhóm ({{MON}}), chọn môn gần nhất với nội dung, việc không liên quan học tập thì chọn nhóm ngoài học tập phù hợp; tags 1 đến 3 phần tử không kèm dấu #, ưu tiên các tag có sẵn được cho; uuTien là cao nếu có hạn gần hoặc kiểm tra thi cử, thap nếu chỉ là ý tưởng để sau, còn lại trung-binh; fixes liệt kê tối đa 5 chỗ đã thật sự sửa, mỗi chỗ dạng "từ cũ thành từ mới" với từ mới khác từ cũ; không sửa gì thì fixes là mảng rỗng. Không đoán thêm chữ cho câu khó hiểu: câu nào nghe không rõ nghĩa thì giữ nguyên. Trả về đúng một đối tượng JSON dạng {"tieuDe":"...","noiDung":"...","monHoc":"COM108","tags":["HọcTập"],"uuTien":"trung-binh","fixes":["..."]}.';

/** Thêm vào khi người dùng tắt lựa chọn "trả lời ngoài ghi chú". */
export const TASK_CHAT_NOTES_ONLY =
  ' Lần này người dùng đã tắt trả lời ngoài ghi chú: bỏ trường hợp (3); nếu ghi chú không có thông tin thì nói rõ là ghi chú không có, đặt nguon là "ghi-chu".';
export const TASK_INSIGHT =
  'Nhiệm vụ lần này: dựa trên số liệu thống kê và danh sách ghi chú (JSON), viết nhận xét tối đa 5 câu văn xuôi: môn nào nhiều hay ít ghi chú, tiến độ (bao nhiêu ghi chú chưa làm, đang làm, đã xong), các ghi chú ưu tiên Cao chưa xong cần chú ý, việc cần làm còn dở, và đúng một gợi ý cụ thể cho tuần tới. Chỉ dùng số liệu và tiêu đề được cung cấp, nêu con số khi nhận xét, không bịa hạn nộp hay sự kiện.';
export const TASK_BRIEFING =
  'Nhiệm vụ lần này: viết bản tin đầu ngày cho người dùng, tối đa 5 câu văn xuôi, giọng thân thiện. Dựa trên danh sách ghi chú (JSON) gồm tiến độ, độ ưu tiên, hạn nộp và việc chưa xong: nêu việc gấp nhất trước (quá hạn hoặc hạn hôm nay, ngày mai), rồi việc đang làm dở, rồi một gợi ý thứ tự làm. Chỉ dùng thông tin được cung cấp; không có hạn nộp nào thì nói rõ là hôm nay không có hạn nộp. Không dùng gạch đầu dòng.';

/* ---------------- Môn học / nhóm: danh sách do nơi gọi truyền vào ---------------- */
export interface SubjectDef {
  code: string;
  name: string;
  color: number;
  kind: 'hoc' | 'khac';
}
export const DEFAULT_SUBJECTS: SubjectDef[] = [
  { code: 'ITI102', name: 'CNTT 4.0', color: 0, kind: 'hoc' },
  { code: 'COM108', name: 'Nhập môn lập trình', color: 1, kind: 'hoc' },
  { code: 'COM109', name: 'Tin học & AI', color: 2, kind: 'hoc' },
  { code: 'CANHAN', name: 'Cá nhân', color: 3, kind: 'khac' },
];
export function cleanSubjects(input: unknown): SubjectDef[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 20) return null;
  const seen = new Set<string>();
  const out: SubjectDef[] = [];
  for (const item of input) {
    const v = (item ?? {}) as Record<string, unknown>;
    const code = String(v.code ?? '').trim();
    const name = String(v.name ?? '').trim().slice(0, 40);
    const color = Number(v.color);
    if (!/^[A-Z0-9-]{1,12}$/.test(code) || !name || seen.has(code)) return null;
    if (!Number.isInteger(color) || color < 0 || color > 7) return null;
    if (v.kind !== 'hoc' && v.kind !== 'khac') return null;
    seen.add(code);
    out.push({ code, name, color, kind: v.kind });
  }
  return out;
}
/** Danh sách môn/nhóm viết thành chữ để đưa vào lời nhắc AI. */
export function subjectsText(subjects: SubjectDef[]): string {
  return subjects.map((x) => `${x.code} = ${x.name}${x.kind === 'khac' ? ', ngoài học tập' : ''}`).join('; ');
}
export const fillSubjects = (subjects: SubjectDef[], text: string) => text.split('{{MON}}').join(subjectsText(subjects));

export function buildInstruction(subjects: SubjectDef[], task: string): string {
  return fillSubjects(subjects, `${ASSISTANT_INSTRUCTION}\n\n${task}`);
}

/** Temperature thấp để câu trả lời chính xác và nhất quán giữa các lần gọi. */
export const AI_TEMPERATURE = 0.2;

/** Mỗi mô hình chỉ được chờ tối đa chừng này; quá hạn thì chuyển sang mô hình kế tiếp. */
export const AI_TIMEOUT_MS = 25000;

export function withTimeout<T>(work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Object.assign(new Error('Mô hình trả lời quá chậm.'), { status: 503 })),
      AI_TIMEOUT_MS,
    );
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Đọc JSON trong câu trả lời của mô hình, bỏ qua hàng rào ``` nếu có. */
export function parseJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Mô hình vừa quá tải hoặc không trả lời thì tạm bỏ qua trong 3 phút, để các lần gọi sau đi thẳng tới
 * mô hình đang chạy thay vì chờ lại mô hình lỗi. Hết 3 phút thì thử lại từ mô hình đầu danh sách.
 */
const MODEL_COOLDOWN_MS = 3 * 60 * 1000;
const modelBusyUntil = new Map<string, number>();

/** Gọi Gemini với System Instruction cho trước, lần lượt qua các mô hình trong MODEL_FALLBACKS. */
export async function generateWithFallback(
  ai: GoogleGenAI,
  contents: string,
  systemInstruction: string,
) {
  let lastError: unknown = null;
  const now = Date.now();
  const ready = MODEL_FALLBACKS.filter((m) => (modelBusyUntil.get(m) ?? 0) <= now);
  // Mọi mô hình đều đang bị tạm bỏ qua thì vẫn thử hết theo thứ tự
  const order = ready.length ? ready : MODEL_FALLBACKS;
  for (const model of order) {
    try {
      const result = await withTimeout(
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            temperature: AI_TEMPERATURE,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
      );
      modelBusyUntil.delete(model);
      return result;
    } catch (error) {
      lastError = error;
      let status = errorStatus(error);
      if (status === 400) {
        // Một số mô hình nhẹ không nhận cấu hình thinking: thử lại không kèm cấu hình đó
        try {
          const result = await withTimeout(
            ai.models.generateContent({
              model,
              contents,
              config: { systemInstruction, temperature: AI_TEMPERATURE },
            }),
          );
          modelBusyUntil.delete(model);
          return result;
        } catch (again) {
          lastError = again;
          status = errorStatus(again);
        }
      }
      if (![404, 429, 500, 503].includes(status)) throw lastError;
      modelBusyUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
      console.warn(`Mô hình ${model} chưa trả lời (lỗi ${status}), tạm bỏ qua 3 phút, thử mô hình kế tiếp.`);
    }
  }
  throw lastError;
}

/* ---------------- Xử lý từng chức năng AI ---------------- */
export interface AiContext {
  ai: GoogleGenAI | null;
  subjects: SubjectDef[];
}
export interface AiReply {
  status: number;
  json: unknown;
}
const reply = (status: number, json: unknown): AiReply => ({ status, json });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AiHandler = (body: any, ctx: AiContext) => Promise<AiReply>;

export const AI_HANDLERS: Record<string, AiHandler> = {
  // Endpoint gợi ý tiêu đề ngắn gọn (tối đa 8 từ tiếng Việt)
  'suggest-title': async (body, ctx) => {
  try {
    const content =
      typeof body?.content === 'string' ? body.content.trim() : '';

    if (!content) {
      return reply(400, { error: 'Vui lòng nhập nội dung ghi chú trước.' });
    }

    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }

    const response = await generateWithFallback(
      ai,
      `Nội dung ghi chú học tập:\n${content}`,
      buildInstruction(ctx.subjects, TASK_TITLE),
    );

    // Mô hình nhẹ đôi khi trả nhiều dòng hoặc kèm nhãn "[Tiêu đề]:"; chỉ lấy dòng đầu có chữ và bỏ nhãn
    const rawTitle = ((response.text ?? '').split('\n').map((l) => l.trim()).find(Boolean) ?? '')
      .replace(/^[-*\d.)\s]*/, '')
      .replace(/^\**\[?\s*tiêu đề\s*\]?\**\s*[:：-]?\s*/i, '')
      .replace(/\*\*/g, '');
    const cleanedTitle = rawTitle
      .replace(/^["'«“]+|["'»”]+$/g, '')
      .replace(/[.!?]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanedTitle) {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }

    const words = cleanedTitle.split(' ');
    const finalTitle = words.slice(0, 8).join(' ');

    return reply(200, { title: finalTitle });
  } catch (error) {
    console.error('Lỗi AI gợi ý tiêu đề:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // Sơ đồ tư duy: AI chia ý trong các ghi chú thành nhánh; ứng dụng tự vẽ sơ đồ từ cấu trúc này
  mindmap: async (body, ctx) => {
  try {
    const topic = typeof body?.topic === 'string' ? body.topic.trim().slice(0, 80) : '';
    const notes = (Array.isArray(body?.notes) ? body.notes : [])
      .filter((n: unknown) => n && typeof (n as { id?: unknown }).id === 'string')
      .slice(0, 40)
      .map((n: Record<string, unknown>) => ({
        id: String(n.id),
        tieuDe: String(n.tieuDe ?? '').slice(0, 120),
        monHoc: String(n.monHoc ?? ''),
        tags: Array.isArray(n.tags) ? n.tags.slice(0, 5) : [],
        noiDung: String(n.noiDung ?? '').slice(0, 1500),
      }));
    if (!notes.length) {
      return reply(400, { error: 'Chưa có ghi chú nào để vẽ sơ đồ.' });
    }
    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const response = await generateWithFallback(
      ai,
      `Chủ đề trung tâm: ${topic || 'Ghi chú của tôi'}\nCác ghi chú (JSON):\n${JSON.stringify(notes)}`,
      buildInstruction(ctx.subjects, TASK_MINDMAP),
    );
    const parsed = parseJsonObject(response.text ?? '');
    const known = new Set(notes.map((n: { id: string }) => n.id));
    const label = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').replace(/^[-*•\d.)\s]+/, '').trim().slice(0, 60);
    type Node = { label: string; ids?: string[]; children: Node[] };
    const clean = (list: unknown, depth: number, max: number): Node[] =>
      (Array.isArray(list) ? list : [])
        .map((x) => (x ?? {}) as Record<string, unknown>)
        .map((x) => ({
          label: label(x.label),
          ...(depth === 1 ? { ids: (Array.isArray(x.ids) ? x.ids : []).map(String).filter((id) => known.has(id)).slice(0, 6) } : {}),
          children: depth < 3 ? clean(x.children, depth + 1, depth === 1 ? 5 : 4) : [],
        }))
        .filter((x) => x.label)
        .slice(0, max);
    const branches = parsed ? clean(parsed.branches, 1, 6) : [];
    if (!branches.length) {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    return reply(200, { title: label(parsed?.title) || topic || 'Ghi chú của tôi', branches });
  } catch (error) {
    console.error('Lỗi AI sơ đồ tư duy:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // Endpoint tóm tắt ghi chú (tối đa 2 câu tiếng Việt, chỉ dựa trên nội dung ghi chú)
  'summarize': async (body, ctx) => {
  try {
    const content =
      typeof body?.content === 'string' ? body.content.trim() : '';
    const title =
      typeof body?.title === 'string' ? body.title.trim() : '';

    if (!content) {
      return reply(400, { error: 'Ghi chú chưa có nội dung để tóm tắt.' });
    }

    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }

    const promptText = title
      ? `Tiêu đề: ${title}\nNội dung ghi chú:\n${content}`
      : `Nội dung ghi chú:\n${content}`;

    const response = await generateWithFallback(
      ai,
      promptText,
      buildInstruction(ctx.subjects, TASK_SUMMARY),
    );

    const summary = (response.text ?? '').trim();
    if (!summary) {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }

    return reply(200, { summary });
  } catch (error) {
    console.error('Lỗi AI tóm tắt ghi chú:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // AI tự phân loại: đề xuất tag và độ ưu tiên cho ghi chú
  'suggest-tags': async (body, ctx) => {
  try {
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const available: string[] = Array.isArray(body?.available)
      ? body.available.filter((t: unknown) => typeof t === 'string').slice(0, 30)
      : [];
    if (!content) {
      return reply(400, { error: 'Ghi chú chưa có nội dung để gắn tag.' });
    }
    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const prompt = [
      `Danh sách tag có sẵn: ${available.length ? available.join(', ') : '(chưa có)'}`,
      title ? `Tiêu đề: ${title}` : '',
      `Nội dung ghi chú:\n${content.slice(0, 3000)}`,
    ]
      .filter(Boolean)
      .join('\n');
    const response = await generateWithFallback(ai, prompt, buildInstruction(ctx.subjects, TASK_TAGS));
    const parsed = parseJsonObject(response.text ?? '');
    const tags = Array.isArray(parsed?.tags)
      ? (parsed.tags as unknown[])
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.replace(/[#,\s]+/g, '').slice(0, 24))
          .filter(Boolean)
          .slice(0, 3)
      : [];
    if (tags.length === 0) {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const uuTien = ['cao', 'trung-binh', 'thap'].includes(String(parsed?.uuTien))
      ? String(parsed?.uuTien)
      : null;
    return reply(200, { tags, uuTien });
  } catch (error) {
    console.error('Lỗi AI gắn tag:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // AI trích danh sách việc cần làm từ ghi chú dài
  'action-items': async (body, ctx) => {
  try {
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!content) {
      return reply(400, { error: 'Ghi chú chưa có nội dung.' });
    }
    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const prompt = title
      ? `Tiêu đề: ${title}\nNội dung ghi chú:\n${content.slice(0, 3000)}`
      : `Nội dung ghi chú:\n${content.slice(0, 3000)}`;
    const response = await generateWithFallback(ai, prompt, buildInstruction(ctx.subjects, TASK_ACTIONS));
    const parsed = parseJsonObject(response.text ?? '');
    if (!parsed || !Array.isArray(parsed.items)) {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const items = (parsed.items as unknown[])
      .filter((t): t is string => typeof t === 'string')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);
    return reply(200, { items });
  } catch (error) {
    console.error('Lỗi AI trích việc cần làm:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // Tìm kiếm ngữ nghĩa: trả lời câu hỏi tự nhiên từ danh sách ghi chú
  'search': async (body, ctx) => {
  try {
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    const input: unknown[] = Array.isArray(body?.notes) ? body.notes : [];
    if (!question) {
      return reply(400, { error: 'Chưa có câu hỏi.' });
    }
    const notes = input
      .filter((n): n is Record<string, unknown> => Boolean(n) && typeof n === 'object')
      .slice(0, 80)
      .map((n) => ({
        id: String(n.id ?? ''),
        tieuDe: String(n.tieuDe ?? '').slice(0, 120),
        thoiGian: String(n.thoiGian ?? ''),
        monHoc: String(n.monHoc ?? ''),
        tags: Array.isArray(n.tags) ? n.tags.slice(0, 5) : [],
        noiDung: String(n.noiDung ?? '').slice(0, 700),
      }))
      .filter((n) => n.id);
    if (notes.length === 0) {
      return reply(200, { answer: 'Chưa có ghi chú nào để tìm.', ids: [] });
    }
    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const prompt = `Câu hỏi: ${question.slice(0, 300)}\n\nDanh sách ghi chú (JSON):\n${JSON.stringify(notes)}`;
    const response = await generateWithFallback(ai, prompt, buildInstruction(ctx.subjects, TASK_SEARCH));
    const parsed = parseJsonObject(response.text ?? '');
    if (!parsed || typeof parsed.answer !== 'string') {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const known = new Set(notes.map((n) => n.id));
    const ids = Array.isArray(parsed.ids)
      ? (parsed.ids as unknown[]).map(String).filter((id) => known.has(id)).slice(0, 6)
      : [];
    const outside = parsed.outside === true && ids.length === 0;
    return reply(200, { answer: parsed.answer.trim(), ids, outside });
  } catch (error) {
    console.error('Lỗi AI tìm kiếm:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // Chatbot: nhận câu lệnh gõ hoặc nói (đã chuyển thành chữ ở trình duyệt), trả lời hoặc soạn sẵn ghi chú
  'chat': async (body, ctx) => {
  try {
    const rawMessages: unknown[] = Array.isArray(body?.messages) ? body.messages : [];
    const messages = rawMessages
      .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === 'object')
      .map((m) => ({
        role: m.role === 'assistant' ? 'Trợ lý' : 'Người dùng',
        text: String(m.text ?? '').slice(0, 1200),
      }))
      .filter((m) => m.text.trim())
      .slice(-8);
    if (messages.length === 0) {
      return reply(400, { error: 'Chưa có tin nhắn.' });
    }
    const input: unknown[] = Array.isArray(body?.notes) ? body.notes : [];
    const notes = input
      .filter((n): n is Record<string, unknown> => Boolean(n) && typeof n === 'object')
      .slice(0, 80)
      .map((n) => ({
        id: String(n.id ?? '').slice(0, 60),
        tieuDe: String(n.tieuDe ?? '').slice(0, 120),
        thoiGian: String(n.thoiGian ?? ''),
        monHoc: String(n.monHoc ?? ''),
        tags: Array.isArray(n.tags) ? n.tags.slice(0, 5) : [],
        tienDo: String(n.tienDo ?? ''),
        uuTien: String(n.uuTien ?? ''),
        hanNop: n.hanNop ? String(n.hanNop).slice(0, 20) : null,
        viecChuaXong: Number(n.viecChuaXong) || 0,
        noiDung: String(n.noiDung ?? '').slice(0, 900),
      }));
    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    // Ngữ cảnh do ứng dụng gửi: màn hình đang mở, ghi chú đang xem, đoạn chữ người dùng bôi đen
    const ngCanh = (body?.context ?? {}) as Record<string, unknown>;
    const focus = (ngCanh.ghiChuDangXem ?? null) as Record<string, unknown> | null;
    const focusId = focus && typeof focus.id === 'string' ? focus.id : '';
    const focusNote = notes.find((n) => n.id === focusId);
    const quote = typeof ngCanh.doanChon === 'string' ? ngCanh.doanChon.slice(0, 800) : '';
    const now = new Date();
    const weekday = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][now.getDay()];
    const pad2 = (v: number) => String(v).padStart(2, '0');
    const contextLines = [
      `Hôm nay: ${weekday}, ${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}.`,
      typeof ngCanh.manHinh === 'string' && ngCanh.manHinh ? `Màn hình đang mở: ${ngCanh.manHinh.slice(0, 60)}.` : 'Không gửi kèm màn hình.',
      focusNote
        ? `Ghi chú đang xem (${String(focus?.cachXem ?? 'đang xem').slice(0, 40)}): id ${focusNote.id}, tiêu đề "${focusNote.tieuDe}".`
        : 'Không có ghi chú đang xem.',
      quote ? `Đoạn người dùng vừa bôi đen: "${quote}"` : 'Không có đoạn bôi đen.',
    ].join('\n');
    const prompt = [
      `NGỮ CẢNH:\n${contextLines}`,
      `Danh sách ghi chú (JSON):\n${JSON.stringify(notes)}`,
      `Cuộc trò chuyện:\n${messages.map((m) => `${m.role}: ${m.text}`).join('\n')}`,
      'Hãy trả lời tin nhắn cuối của Người dùng.',
    ].join('\n\n');
    const allowGeneral = body?.allowGeneral !== false;
    const response = await generateWithFallback(
      ai,
      prompt,
      buildInstruction(ctx.subjects, allowGeneral ? TASK_CHAT : TASK_CHAT + TASK_CHAT_NOTES_ONLY),
    );
    const parsed = parseJsonObject(response.text ?? '');
    if (!parsed || typeof parsed.reply !== 'string') {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    let note: Record<string, unknown> | null = null;
    const draft = parsed.note as Record<string, unknown> | null | undefined;
    if (
      draft &&
      typeof draft === 'object' &&
      typeof draft.noiDung === 'string' &&
      draft.noiDung.trim() &&
      ctx.subjects.some((x) => x.code === String(draft.monHoc))
    ) {
      note = {
        tieuDe: String(draft.tieuDe ?? '').trim().slice(0, 120),
        noiDung: draft.noiDung.trim().slice(0, 3000),
        monHoc: String(draft.monHoc),
        tags: Array.isArray(draft.tags)
          ? (draft.tags as unknown[])
              .filter((t): t is string => typeof t === 'string')
              .map((t) => t.replace(/[#,\s]+/g, '').slice(0, 24))
              .filter(Boolean)
              .slice(0, 3)
          : [],
        uuTien: ['cao', 'trung-binh', 'thap'].includes(String(draft.uuTien)) ? String(draft.uuTien) : 'trung-binh',
      };
    }
    const nguon = allowGeneral && parsed.nguon === 'ngoai' && !note ? 'ngoai' : 'ghi-chu';
    // Chỉ giữ đề xuất hành động hợp lệ: đúng loại, id có thật, giá trị trong danh sách cho phép
    const known = new Set(notes.map((n) => n.id));
    const actions: Record<string, unknown>[] = [];
    for (const item of Array.isArray(parsed.actions) ? (parsed.actions as unknown[]) : []) {
      const v = (item ?? {}) as Record<string, unknown>;
      const id = String(v.id ?? '');
      const value = String(v.value ?? '');
      if (v.type === 'mo_man_hinh' && ['list', 'planner', 'study', 'dashboard', 'categories'].includes(value)) {
        actions.push({ type: 'mo_man_hinh', value });
      } else if (v.type === 've_so_do' && (value === 'tat-ca' || known.has(value) || ctx.subjects.some((x) => x.code === value))) {
        actions.push({ type: 've_so_do', value });
      } else if (!known.has(id)) {
        continue;
      } else if (v.type === 'mo_ghi_chu') {
        actions.push({ type: 'mo_ghi_chu', id });
      } else if (v.type === 'doi_tien_do' && ['chua', 'dang', 'xong'].includes(value)) {
        actions.push({ type: 'doi_tien_do', id, value });
      } else if (v.type === 'doi_uu_tien' && ['cao', 'trung-binh', 'thap'].includes(value)) {
        actions.push({ type: 'doi_uu_tien', id, value });
      } else if (v.type === 'dat_han_nop' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
        actions.push({ type: 'dat_han_nop', id, value });
      } else if (v.type === 'them_tag' && Array.isArray(v.tags)) {
        const tags = (v.tags as unknown[])
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.replace(/[#,\s]+/g, '').slice(0, 24))
          .filter(Boolean)
          .slice(0, 3);
        if (tags.length) actions.push({ type: 'them_tag', id, tags });
      }
      if (actions.length >= 3) break;
    }
    const ids = (Array.isArray(parsed.ids) ? (parsed.ids as unknown[]) : [])
      .map((v) => String(v))
      .filter((v, i, arr) => known.has(v) && arr.indexOf(v) === i)
      .slice(0, 4);
    return reply(200, { reply: parsed.reply.trim(), note, nguon, actions, ids: nguon === 'ngoai' ? [] : ids });
  } catch (error) {
    console.error('Lỗi chatbot AI:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // Thanh AI 1 chạm: giải thích ghi chú dễ hiểu hơn
  'explain': async (body, ctx) => {
  try {
    const content = typeof body?.content === 'string' ? body.content.trim().slice(0, 4000) : '';
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 200) : '';
    if (!content) {
      return reply(400, { error: 'Ghi chú chưa có nội dung.' });
    }
    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const response = await generateWithFallback(ai, `Tiêu đề: ${title}\nNội dung ghi chú:\n${content}`, buildInstruction(ctx.subjects, TASK_EXPLAIN));
    const explain = (response.text ?? '').trim();
    if (!explain) {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    return reply(200, { explain });
  } catch (error) {
    console.error('Lỗi AI giải thích:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // Ghi chú bằng giọng nói: lời nói đã chuyển thành chữ -> ghi chú 5 trường đã sửa chính tả
  'voice-note': async (body, ctx) => {
  try {
    const transcript = typeof body?.transcript === 'string' ? body.transcript.trim().slice(0, 3000) : '';
    if (!transcript) {
      return reply(400, { error: 'Chưa có lời nói.' });
    }
    const available: string[] = Array.isArray(body?.available)
      ? (body.available as unknown[]).filter((t): t is string => typeof t === 'string').slice(0, 30)
      : [];
    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const response = await generateWithFallback(
      ai,
      `Tag có sẵn: ${available.join(', ') || 'HọcTập, CôngViệc, CáNhân'}\n\nLời người dùng nói (đã chuyển thành chữ):\n${transcript}`,
      buildInstruction(ctx.subjects, TASK_VOICE_NOTE),
    );
    const parsed = parseJsonObject(response.text ?? '');
    if (!parsed || typeof parsed.noiDung !== 'string' || !parsed.noiDung.trim()) {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const note = {
      tieuDe: String(parsed.tieuDe ?? '').trim().slice(0, 120),
      noiDung: parsed.noiDung.trim().slice(0, 3000),
      monHoc: ctx.subjects.some((x) => x.code === String(parsed.monHoc)) ? String(parsed.monHoc) : ctx.subjects[0].code,
      tags: Array.isArray(parsed.tags)
        ? (parsed.tags as unknown[])
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.replace(/[#,\s]+/g, '').slice(0, 24))
            .filter(Boolean)
            .slice(0, 3)
        : [],
      uuTien: ['cao', 'trung-binh', 'thap'].includes(String(parsed.uuTien)) ? String(parsed.uuTien) : 'trung-binh',
    };
    const fixes = Array.isArray(parsed.fixes)
      ? (parsed.fixes as unknown[])
          .filter((f): f is string => typeof f === 'string')
          .map((f) => f.slice(0, 80))
          // bỏ dòng sửa vô nghĩa kiểu "a thành a"
          .filter((f) => {
            const parts = f.split(' thành ');
            return parts.length !== 2 || parts[0].trim().toLowerCase() !== parts[1].trim().toLowerCase();
          })
          .slice(0, 5)
      : [];
    return reply(200, { note, fixes });
  } catch (error) {
    console.error('Lỗi AI ghi chú giọng nói:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // AI viết nhận xét từ số liệu thống kê
  'insight': async (body, ctx) => {
  try {
    const stats = body?.stats;
    const input: unknown[] = Array.isArray(body?.notes) ? body.notes : [];
    if (!stats || typeof stats !== 'object') {
      return reply(400, { error: 'Chưa có số liệu.' });
    }
    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const notes = input.slice(0, 80).map((n) => {
      const v = (n ?? {}) as Record<string, unknown>;
      return {
        tieuDe: String(v.tieuDe ?? '').slice(0, 120),
        monHoc: String(v.monHoc ?? ''),
        thoiGian: String(v.thoiGian ?? ''),
        uuTien: String(v.uuTien ?? ''),
        tienDo: String(v.tienDo ?? ''),
        viecChuaXong: Array.isArray(v.viecChuaXong) ? v.viecChuaXong.slice(0, 8) : [],
      };
    });
    const prompt = `Số liệu thống kê (JSON):\n${JSON.stringify(stats).slice(0, 4000)}\n\nDanh sách ghi chú (JSON):\n${JSON.stringify(notes)}`;
    const response = await generateWithFallback(ai, prompt, buildInstruction(ctx.subjects, TASK_INSIGHT));
    const insight = (response.text ?? '').trim();
    if (!insight) {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    return reply(200, { insight });
  } catch (error) {
    console.error('Lỗi AI phân tích:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
  // Bản tin hôm nay: AI tóm việc nên làm từ tiến độ, độ ưu tiên và hạn nộp
  'briefing': async (body, ctx) => {
  try {
    const input: unknown[] = Array.isArray(body?.notes) ? body.notes : [];
    const homNay = typeof body?.homNay === 'string' ? body.homNay.slice(0, 20) : '';
    const ai = ctx.ai;
    if (!ai) {
      return reply(503, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    const notes = input.slice(0, 40).map((n) => {
      const v = (n ?? {}) as Record<string, unknown>;
      return {
        tieuDe: String(v.tieuDe ?? '').slice(0, 120),
        monHoc: String(v.monHoc ?? ''),
        ngay: String(v.ngay ?? ''),
        uuTien: String(v.uuTien ?? ''),
        tienDo: String(v.tienDo ?? ''),
        hanNop: v.hanNop ? String(v.hanNop).slice(0, 60) : null,
        viecChuaXong: Array.isArray(v.viecChuaXong) ? v.viecChuaXong.slice(0, 6) : [],
      };
    });
    const prompt = `Hôm nay là ngày ${homNay}.\n\nDanh sách ghi chú (JSON):\n${JSON.stringify(notes)}`;
    const response = await generateWithFallback(ai, prompt, buildInstruction(ctx.subjects, TASK_BRIEFING));
    const briefing = (response.text ?? '').trim();
    if (!briefing) {
      return reply(502, { error: 'Chưa gọi được AI, thử lại sau.' });
    }
    return reply(200, { briefing });
  } catch (error) {
    console.error('Lỗi AI bản tin:', error);
    return reply(500, { error: 'Chưa gọi được AI, thử lại sau.' });
  }
  },
};

/** Cấu hình AI đang dùng, để hiện ở màn hình Quản lý danh mục (chỉ xem). */
export function aiConfig(subjects: SubjectDef[], hasKey: boolean) {
  return {
  models: MODEL_FALLBACKS,
  temperature: AI_TEMPERATURE,
  systemInstruction: fillSubjects(subjects, ASSISTANT_INSTRUCTION),
  tasks: [
    { name: 'AI gợi ý tiêu đề', instruction: TASK_TITLE },
    { name: 'AI tóm tắt', instruction: TASK_SUMMARY },
    { name: 'AI gắn tag', instruction: TASK_TAGS },
    { name: 'AI việc cần làm', instruction: TASK_ACTIONS },
    { name: 'Hỏi AI', instruction: TASK_SEARCH },
    { name: 'Trợ lý AI nổi có ngữ cảnh (chat, giọng nói, đề xuất hành động)', instruction: fillSubjects(subjects, TASK_CHAT) },
    { name: 'AI phân tích (Thống kê)', instruction: TASK_INSIGHT },
    { name: 'Bản tin hôm nay', instruction: TASK_BRIEFING },
    { name: 'Giải thích dễ hiểu (chi tiết ghi chú)', instruction: TASK_EXPLAIN },
    { name: 'Ghi chú bằng giọng nói', instruction: fillSubjects(subjects, TASK_VOICE_NOTE) },
    { name: 'Sơ đồ tư duy', instruction: TASK_MINDMAP },
  ],
  hasKey,
  };
}
