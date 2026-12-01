const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

const { addMetaDataItemToMainApplication, getMainApplicationOrThrow } =
  AndroidConfig.Manifest;

// FCM 은 기본으로 첫 실행 때 토큰을 만들어 Google 에 보낸다. 처리방침대로 로그인·알림 허용 뒤에만 보내도록 끈다
// (토큰은 expo-notifications 가 getToken 을 직접 부를 때 만들어진다).
function setFcmAutoInitDisabled(androidManifest) {
  addMetaDataItemToMainApplication(
    getMainApplicationOrThrow(androidManifest),
    "firebase_messaging_auto_init_enabled",
    "false",
  );
  return androidManifest;
}

module.exports = function withFcmAutoInitDisabled(config) {
  return withAndroidManifest(config, (manifestConfig) => {
    manifestConfig.modResults = setFcmAutoInitDisabled(
      manifestConfig.modResults,
    );
    return manifestConfig;
  });
};

module.exports.setFcmAutoInitDisabled = setFcmAutoInitDisabled;
