import { resolveUseCaseDisplayName } from "./visionEventsConfig";
import { VisionEventsWireUpTabs } from "./VisionEventsWireUp";
import { ve } from "./visionEventsM3Classes";

/** 设置向导第 2 步：接入说明标题 + WireUpTabs */
export function VisionEventsSendEventsStep({ useCaseName }: { useCaseName: string }) {
  const displayName = resolveUseCaseDisplayName(useCaseName);

  return (
    <VisionEventsWireUpTabs
      useCaseName={useCaseName}
      header={
        <div className="flex flex-col gap-1">
          <h3 className={ve.titleSm}>
            向 <span className="text-primary">{displayName}</span> 发送事件
          </h3>
          <p className={ve.body}>
            {displayName} 已就绪。现在即可接入，也可稍后从用例菜单返回继续配置。
          </p>
        </div>
      }
    />
  );
}
