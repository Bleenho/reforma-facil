import { describe, expect, it } from "vitest";
import { base64UrlToBytes, detectPlatform, resumoAparelho } from "./platform";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const SAMSUNG =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";

describe("tipo de aparelho", () => {
  it("reconhece iPhone, iPad (que se diz Mac) e Android", () => {
    expect(detectPlatform(IPHONE)).toBe("ios");
    expect(detectPlatform(IPAD, 5)).toBe("ios");
    expect(detectPlatform(IPAD, 0)).toBe("desktop"); // Mac de verdade
    expect(detectPlatform(ANDROID)).toBe("android");
    expect(detectPlatform(WINDOWS)).toBe("desktop");
  });

  it("resume o aparelho em poucas palavras", () => {
    expect(resumoAparelho(IPHONE)).toBe("iPhone/iPad · Safari");
    expect(resumoAparelho(ANDROID)).toBe("Android · Chrome");
    expect(resumoAparelho(SAMSUNG)).toBe("Android · Samsung Internet");
    expect(resumoAparelho(WINDOWS)).toBe("Windows · Edge");
  });
});

describe("chave pública para o navegador", () => {
  it("converte base64url em bytes", () => {
    expect(Array.from(base64UrlToBytes("AQID_-8"))).toEqual([1, 2, 3, 255, 239]);
  });
});
