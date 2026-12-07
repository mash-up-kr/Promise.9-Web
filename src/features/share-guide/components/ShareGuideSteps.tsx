import { Text } from "@promise9/ui/text/Text";
import { View } from "react-native";

interface ShareGuideStepsProps {
  steps: readonly string[];
}

export function ShareGuideSteps({ steps }: ShareGuideStepsProps) {
  return (
    <View className="w-full gap-3.5 pt-1 pl-1">
      {steps.map((step, index) => (
        <View key={step} className="flex-row items-center gap-3">
          <View className="size-6 items-center justify-center rounded-full bg-opacity-white-10">
            <Text variant="label-2-semibold" className="text-text-strong">
              {index + 1}
            </Text>
          </View>
          <Text variant="body-2-normal" className="text-text-strong">
            {step}
          </Text>
        </View>
      ))}
    </View>
  );
}
