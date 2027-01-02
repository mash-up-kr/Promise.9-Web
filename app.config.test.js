/**
 * @jest-environment node
 */
const fs = require("node:fs");
const path = require("node:path");
const appConfig = require("./app.json");
const easConfig = require("./eas.json");

function shareExtensionOptions() {
  const entry = appConfig.expo.plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === "expo-share-extension",
  );
  return entry[1];
}

// 지도·SNS 앱은 링크를 URL 이 아닌 텍스트로 공유한다 — 텍스트도 받아야 공유시트에 링띵동이 뜬다.
test("iOS 공유 익스텐션은 URL 과 텍스트 공유를 모두 받는다", () => {
  const types = shareExtensionOptions().activationRules.map(
    (rule) => rule.type,
  );
  expect(types).toEqual(expect.arrayContaining(["url", "text"]));
});

// 업데이트 안내 버튼과 expo-store-review 가 함께 읽는 스토어 주소 — 빠지면 둘 다 조용히 아무것도 못 한다.
test("스토어 주소가 app.json 에 들어 있다", () => {
  expect(appConfig.expo.ios.appStoreUrl).toMatch(
    /^https:\/\/apps\.apple\.com\//,
  );
  expect(appConfig.expo.android.playStoreUrl).toContain(
    appConfig.expo.android.package,
  );
});

// 최상위 키는 Android strings.xml 에도 들어가 release lint(ExtraTranslation)가 빌드를 막는다 — iOS 키는 ios 블록에.
test("iOS 전용 지역화 키는 ios 블록에만 둔다", () => {
  for (const { ios, android, ...shared } of Object.values(
    appConfig.expo.locales,
  )) {
    expect(Object.keys(shared)).toEqual([]);
  }
  expect(appConfig.expo.locales.ko.ios.CFBundleDisplayName).toBe("링띵동");
});

// OTA 호환 기준은 앱 버전 — 같은 버전 설치본에만 JS 업데이트가 간다. 네이티브를 바꾼 빌드는 반드시 버전을 올린다는
// release.md 규칙이 지켜질 때만 안전하다(정책을 바꾸면 기존 설치본이 받을 수 있는 업데이트가 달라진다).
test("OTA 업데이트는 같은 앱 버전 설치본에만 내려간다", () => {
  expect(appConfig.expo.runtimeVersion).toEqual({ policy: "appVersion" });
  expect(appConfig.expo.updates.url).toBe(
    `https://u.expo.dev/${appConfig.expo.extra.eas.projectId}`,
  );
});

// 채널은 빌드에 박힌다 — 빠지면 그 빌드는 OTA 를 영영 못 받는다.
test("스토어·내부 배포 빌드는 같은 이름의 OTA 채널을 갖는다", () => {
  expect(easConfig.build.production.channel).toBe("production");
  expect(easConfig.build.preview.channel).toBe("preview");
});

// iOS 공유 익스텐션은 메모리 한도가 빡빡하다 — expo-updates 와 그 의존 모듈은 익스텐션에 싣지 않는다.
test("iOS 공유 익스텐션에서 expo-updates 의존 모듈을 뺀다", () => {
  expect(shareExtensionOptions().excludedPackages).toEqual(
    expect.arrayContaining([
      "expo-eas-client",
      "expo-manifests",
      "expo-json-utils",
      "expo-structured-headers",
      "expo-updates-interface",
    ]),
  );
});

// 분석 수집은 앱 루트에서만 쓴다 — 공유 익스텐션에 네이티브 난수 모듈을 싣지 않는다.
test("iOS 공유 익스텐션에서 분석용 네이티브 모듈을 뺀다", () => {
  expect(shareExtensionOptions().excludedPackages).toContain("expo-crypto");
});

// 로컬 Android Release 빌드가 expo-updates KSP 단계에서 Metaspace 부족으로 죽지 않게 한다.
test("Gradle Metaspace 플러그인이 등록돼 있다", () => {
  expect(appConfig.expo.plugins).toContain(
    "./plugins/withAndroidGradleJvmArgs",
  );
});

// 푸시 수신은 앱 프로세스만 한다 — 메모리 한도가 빡빡한 iOS 공유 익스텐션에는 그 의존 모듈까지 싣지 않는다.
test("알림 플러그인을 등록하고 iOS 공유 익스텐션에서는 그 의존 모듈과 함께 뺀다", () => {
  expect(appConfig.expo.plugins).toContainEqual([
    "expo-notifications",
    expect.objectContaining({ defaultChannel: "reminder" }),
  ]);
  expect(shareExtensionOptions().excludedPackages).toEqual(
    expect.arrayContaining(["expo-notifications", "expo-application"]),
  );
});

// 처리방침은 로그인·알림 허용 뒤에만 토큰을 보낸다고 고지한다 — FCM 이 첫 실행 때 토큰을 만들지 않게 한다.
test("FCM 자동 초기화를 끄는 플러그인이 등록돼 있다", () => {
  expect(appConfig.expo.plugins).toContain("./plugins/withFcmAutoInitDisabled");
});

// FCM 은 이 파일이 있어야 토큰을 만든다 — 빠지면 Android 푸시 등록이 조용히 실패한다.
test("Android 는 저장소의 google-services.json 을 쓴다", () => {
  const file = appConfig.expo.android.googleServicesFile;
  expect(file).toBe("./google-services.json");
  expect(fs.existsSync(path.join(__dirname, file))).toBe(true);
});

// Play 는 DEX 가 10MB 를 넘는 앱에 난독화 25% 이상을 요구한다(2027-02-15 시행) — 꺼지면 노출·게시가 제한될 수 있다.
test("Android 릴리즈 빌드는 R8 로 코드를 축소·난독화한다", () => {
  const [, options] = appConfig.expo.plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === "expo-build-properties",
  );
  expect(options.android.enableMinifyInReleaseBuilds).toBe(true);
});
