import { useRef, useState } from "react";
import { fmtSize } from "../lib/verdict.js";

export default function Dropzone({ accept, maxMb, file, onFile, hint, disabled }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [err, setErr] = useState("");

  const take = (f) => {
    if (!f) return;
    if (f.size > maxMb * 1048576) { setErr(`File is ${fmtSize(f.size)}. The limit is ${maxMb} MB.`); return; }
    setErr("");
    onFile(f);
  };

  return (
    <div>
      <div
        role="button" tabIndex={0} aria-disabled={disabled}
        onClick={() => !disabled && input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !disabled && input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); !disabled && take(e.dataTransfer.files?.[0]); }}
        className={`flex min-h-[160px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-8 text-center transition-colors ${over ? "border-brand bg-brand/10" : "border-line bg-navy/60 hover:border-brand/60"} ${disabled ? "opacity-50" : ""}`}
      >
        {file ? (
          <>
            <p className="max-w-full truncate text-sm font-medium text-white">{file.name}</p>
            <p className="mt-1 text-xs text-muted num">{fmtSize(file.size)}. Click to choose a different file.</p>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-white">Drop a file here or click to browse</p>
            <p className="mt-1 text-xs text-muted">{hint}</p>
          </>
        )}
        <input ref={input} type="file" accept={accept} className="hidden" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {err && <p className="mt-2 text-sm text-fake" role="alert">{err}</p>}
    </div>
  );
}
