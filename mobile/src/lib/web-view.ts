// Nhận ra WebView Android — màn con trong app AiiGrow Con (agent-android ManTre). Thuần (không React / Expo) để test.

/** Tên trình duyệt là của WebView Android («; wv)»). */
export const laWebViewAndroid = (ten: string | undefined): boolean => !!ten && /; wv\)/.test(ten);

/** Thu tiếng được không. WebView Android vẫn có MediaRecorder + getUserMedia (`coMay`) nhưng AiiGrow Con không có quyền micro ⇒ bấm thu là lỗi (#1467). */
export const thuTiengDuoc = (coMay: boolean, ten: string | undefined): boolean => coMay && !laWebViewAndroid(ten);
