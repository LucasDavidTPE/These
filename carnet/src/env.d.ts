/// <reference types="vite/client" />
declare const __APP_VERSION__: string;
/** Where the site serves the OCR engine and its languages (`ocr/<version>/`, see vite.config.ts). */
declare const __OCR_DIR__: string;

declare module "tesseract.js/dist/tesseract.esm.min.js" {
  import Tesseract from "tesseract.js";
  export default Tesseract;
}
