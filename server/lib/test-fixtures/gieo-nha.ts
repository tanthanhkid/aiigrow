// Gieo dữ liệu một nhà vào MỌI bảng có cột family_id (đọc information_schema) — dùng chung cho test đổi nhà (#877) và rút lại (#928).
import { q } from "../db.ts";
import { sha } from "../auth.ts";
import { bangTvTb } from "../thanh-vien.ts";
import { bangM4b } from "../tuan-thu.ts";
import { bangMang } from "../dns-gia-dinh.ts";
import { bangLog } from "../log-may.ts";
import { damBaoBang } from "../admin.ts";

export async function bangCoFamilyId() {
  await bangTvTb(); await bangM4b(); await bangMang(); await bangLog(); await damBaoBang();
  return (await q<{ table_name: string }>(`select table_name from information_schema.columns where column_name = 'family_id' and table_schema = 'public' order by 1`)).map((x) => x.table_name);
}

/** Gieo MỘT dòng vào mọi bảng có family_id (trừ parents / loi_moi đã có sẵn), tự điền cột bắt buộc theo kiểu + khoá ngoại. → số dòng mỗi bảng. */
export async function gieo(fam: string, conId: string, mayId: string, nguoiId: string) {
  const bang = await bangCoFamilyId();
  const thuTu = ["children", "devices", ...bang.filter((b) => !["children", "devices", "parents", "loi_moi"].includes(b))];
  const dem: Record<string, number> = {};
  for (const b of thuTu) {
    const cot = await q<{ column_name: string; data_type: string; is_nullable: string; column_default: string | null }>(
      `select column_name, data_type, is_nullable, column_default from information_schema.columns where table_name = $1 and table_schema = 'public' order by ordinal_position`, [b]);
    const fk = Object.fromEntries((await q<{ col: string; bang: string }>(
      `select a.attname as col, c.confrelid::regclass::text as bang from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
        where c.contype = 'f' and c.conrelid = $1::regclass`, [b])).map((x) => [x.col, x.bang]));
    const ten: string[] = [], val: unknown[] = [];
    const them = (c: string, v: unknown) => { ten.push(c); val.push(v); };
    for (const c of cot) {
      const goi = c.column_name;
      if (goi === "family_id") { them(goi, fam); continue; }
      if (b === "children" && goi === "id") { them(goi, conId); continue; }
      if (b === "devices" && goi === "id") { them(goi, mayId); continue; }
      if (goi === "child_id" && b !== "children") { them(goi, conId); continue; }
      if (goi === "device_id" && b !== "devices" && (c.is_nullable === "NO" || b === "tuan_thu_may" || b === "device_children" || b === "dns_thiet_bi")) { them(goi, mayId); continue; }
      if (fk[goi] === "parents") { them(goi, nguoiId); continue; }
      if (c.is_nullable === "YES" || c.column_default !== null) continue;
      const k = `${b}_${goi}_${Math.random().toString(36).slice(2, 8)}`;
      if (c.data_type === "text") them(goi, goi === "token_hash" ? sha(k) : k);
      else if (["integer", "bigint", "smallint", "double precision", "numeric"].includes(c.data_type)) them(goi, 0);
      else if (c.data_type === "boolean") them(goi, false);
      else if (c.data_type === "jsonb") them(goi, "{}");
      else if (c.data_type.startsWith("timestamp")) them(goi, new Date().toISOString());
      else throw new Error(`gieo: chưa biết kiểu ${c.data_type} của ${b}.${goi}`);
    }
    if (b !== "children") await q(`insert into ${b}(${ten.join(",")}) values (${ten.map((_, i) => `$${i + 1}${["jsonb"].includes(cot.find((c) => c.column_name === ten[i])?.data_type ?? "") ? "::text::jsonb" : ""}`).join(",")})`, val);
    dem[b] = Number((await q<{ n: string }>(`select count(*) as n from ${b} where family_id = $1`, [fam]))[0].n);
  }
  return dem;
}
export const demBang = async (fam: string) => Object.fromEntries(await Promise.all((await bangCoFamilyId()).map(async (b) =>
  [b, Number((await q<{ n: string }>(`select count(*) as n from ${b} where family_id = $1`, [fam]))[0].n)] as const)));
