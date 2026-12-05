import { useTranslation } from "react-i18next"

const IndeterminateProgress = () => {
  const { t } = useTranslation("shared")
  return (
    <div className="relative w-full h-1">
      <div
        role="progressbar"
        aria-label={t(($) => $.shared.progress.loading)}
        aria-valuemin={0}
        aria-valuemax={1}
        className="absolute inset-0 overflow-hidden bg-secondary"
      >
        <div
          className="absolute top-0 bottom-0 left-0 w-1/3 bg-primary"
          style={{ animation: 'indeterminate 1s infinite linear' }}
        />
      </div>
      <style>
        {`
          @keyframes indeterminate {
            0% {
              transform: translateX(-100%);
            }
            100% {
              transform: translateX(400%);
            }
          }
        `}
      </style>
    </div>
  );
};

export default IndeterminateProgress;
