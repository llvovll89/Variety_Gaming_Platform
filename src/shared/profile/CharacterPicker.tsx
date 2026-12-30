import { useRef, useState } from "react";
import { PlusIcon } from "@phosphor-icons/react/dist/icons/Plus";
import { CHARACTERS, DEFAULT_CHARACTER_ID } from "./characters";
import { CUSTOM_CHARACTER_ID, type PhotoResult } from "./useProfile";
import { L } from "../lang";

interface CharacterPickerProps {
  defaultImage?: string;
  selectedId: string;
  onSelect: (id: string) => void;
  customImage: string | null;
  onUploadFile: (file: File) => Promise<PhotoResult>;
  /** Match the StartMenu's own theme — "dark" (default) for the neon games, "light" for
   * hachuping-balloon's pastel sky theme. A single white-based translucent style reads fine
   * on dark cards but goes nearly invisible on a light card, so the empty-tile styling needs
   * to know which background it's sitting on. */
  tone?: "dark" | "light";
}

export default function CharacterPicker({
  defaultImage,
  selectedId,
  onSelect,
  customImage,
  onUploadFile,
  tone = "dark",
}: CharacterPickerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<Exclude<PhotoResult, "saved"> | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setProblem(null);
    const result = file.type.startsWith("image/") ? await onUploadFile(file) : "unreadable";
    setProblem(result === "saved" ? null : result);
  };

  const idleTileClass =
    tone === "light"
      ? "bg-black/5 ring-1 ring-black/15 hover:bg-black/10 active:scale-95"
      : "bg-white/5 ring-1 ring-white/10 hover:bg-white/10 active:scale-95";

  const tileClass = (active: boolean) =>
    `flex items-center justify-center rounded-2xl p-1.5 transition ${
      active ? "scale-105 bg-pink-500/30 ring-2 ring-pink-400" : idleTileClass
    }`;

  const uploadTileClass =
    tone === "light"
      ? "bg-black/5 text-black/50 ring-1 ring-dashed ring-black/25 hover:bg-black/10 hover:text-black/70"
      : "bg-white/5 text-white/60 ring-1 ring-dashed ring-white/25 hover:bg-white/10 hover:text-white/90";

  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-3">
      {CHARACTERS.map((c) => (
        <button key={c.id} type="button" title={c.name} aria-pressed={selectedId === c.id} onClick={() => onSelect(c.id)} className={tileClass(selectedId === c.id)}>
          <img src={c.id === DEFAULT_CHARACTER_ID && defaultImage ? defaultImage : c.image} alt={c.name} className="h-14 w-14 rounded-full object-contain" />
        </button>
      ))}

      {customImage && (
        <button
          type="button"
          onClick={() => onSelect(CUSTOM_CHARACTER_ID)}
          className={tileClass(selectedId === CUSTOM_CHARACTER_ID)}
        >
          <img src={customImage} alt={L("내 캐릭터", "My character")} className="h-14 w-14 rounded-full object-cover object-top" />
        </button>
      )}

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        title={L("내 사진으로 캐릭터 만들기", "Make a character from my photo")}
        className={`flex h-17 w-17 flex-col items-center justify-center gap-0.5 rounded-2xl p-1.5 transition active:scale-95 ${uploadTileClass}`}
      >
        <PlusIcon size={18} weight="bold" />
        <span className="text-[11px] leading-none">{L("내 사진", "My photo")}</span>
      </button>
      <input ref={fileInputRef} type="file" accept="image/*" onChange={e => void handleFileChange(e)} className="hidden" />
      <p role="status" className={problem ? `w-full text-center text-[13px] leading-snug ${tone === "light" ? "text-black/70" : "text-white/80"}` : "hidden"}>
        {problem === "unreadable" && L("사진을 읽지 못했어요. JPG나 PNG 사진을 골라 주세요.", "Could not read that photo. Choose a JPG or PNG.")}
        {problem === "session" && L("저장 공간이 모자라 이번에만 쓰여요.", "Storage is full, so this photo is kept for this visit only.")}
      </p>
    </div>
  );
}
