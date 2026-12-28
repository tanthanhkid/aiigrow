// #1487: trang /trang-chan hỏi trạng thái, xin mở trang, xin vay sao — chỉ bằng vé trong thân yêu cầu (lib/ve-trang-chan.ts).
import { batLoi, docJson, json } from "@/lib/api.ts";
import { nguonGoi } from "@/lib/gia-dinh.ts";
import { xuLyTrangChan } from "@/lib/ve-trang-chan.ts";

export async function POST(req: Request) {
  try {
    return json(await xuLyTrangChan(await docJson(req), nguonGoi(req.headers)));
  } catch (e) {
    return batLoi(e);
  }
}
