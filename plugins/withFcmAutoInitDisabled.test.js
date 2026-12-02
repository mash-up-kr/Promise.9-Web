/**
 * @jest-environment node
 */
const { setFcmAutoInitDisabled } = require("./withFcmAutoInitDisabled");

const manifest = (metaData) => ({
  manifest: {
    application: [
      { $: { "android:name": ".MainApplication" }, "meta-data": metaData },
    ],
  },
});

const autoInit = (result) =>
  result.manifest.application[0]["meta-data"].filter(
    (item) => item.$["android:name"] === "firebase_messaging_auto_init_enabled",
  );

test("FCM 자동 초기화를 끄는 meta-data 를 추가한다", () => {
  expect(autoInit(setFcmAutoInitDisabled(manifest([])))).toEqual([
    {
      $: {
        "android:name": "firebase_messaging_auto_init_enabled",
        "android:value": "false",
      },
    },
  ]);
});

test("이미 있으면 false 로 덮어쓰고 중복으로 넣지 않는다", () => {
  const result = setFcmAutoInitDisabled(
    manifest([
      {
        $: {
          "android:name": "firebase_messaging_auto_init_enabled",
          "android:value": "true",
        },
      },
    ]),
  );
  expect(autoInit(result)).toHaveLength(1);
  expect(autoInit(result)[0].$["android:value"]).toBe("false");
});
