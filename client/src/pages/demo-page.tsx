import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Calculator, RotateCcw } from "lucide-react";
import { AlertBanner, Badge, BrandLogo, Button, Card, PageHeader } from "../components/ui";
import {
  calculateDemoSolarEstimate,
  type DemoCalculationResult
} from "../lib/demo-calculation";
import {
  DEFAULT_DEMO_RAW_INPUTS,
  demoInputSchema,
  type DemoRawInputs
} from "../schemas/demo";

type FieldKey = keyof DemoRawInputs;
const IS_PUBLIC_DEMO_MODE = import.meta.env.VITE_PUBLIC_DEMO_MODE === "true";

const FIELD_META: Array<{
  key: FieldKey;
  label: string;
  unit: string;
  step: string;
  hint: string;
}> = [
  {
    key: "panelAreaM2",
    label: "Panel area",
    unit: "m²",
    step: "any",
    hint: "Total active array surface area (> 0 to 10,000 m²)."
  },
  {
    key: "peakSunHours",
    label: "Peak sunlight hours (PSH)",
    unit: "h/day",
    step: "any",
    hint: "Equivalent hours at standard reference irradiance of 1 kW/m² (0 to 10), not clock daylight duration."
  },
  {
    key: "efficiencyPercent",
    label: "Panel efficiency",
    unit: "%",
    step: "any",
    hint: "Module nameplate conversion efficiency (> 0% to 30%)."
  },
  {
    key: "performanceRatio",
    label: "System performance ratio (PR)",
    unit: "0–1",
    step: "0.01",
    hint: "Aggregates wiring, inverter, temperature, and soiling losses (> 0 to 1.00)."
  },
  {
    key: "tariffInrPerKwh",
    label: "Electricity tariff",
    unit: "INR/kWh",
    step: "any",
    hint: "Grid tariff in INR per kWh (0 to 100)."
  }
];

function evaluateRawInputs(raw: DemoRawInputs): {
  result: DemoCalculationResult | null;
  errors: Partial<Record<FieldKey, string>>;
} {
  const parsed = demoInputSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Partial<Record<FieldKey, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as FieldKey | undefined;
      if (key && !errors[key]) {
        errors[key] = issue.message;
      }
    }
    return { result: null, errors };
  }
  return { result: calculateDemoSolarEstimate(parsed.data), errors: {} };
}

export function DemoPage() {
  const [inputs, setInputs] = useState<DemoRawInputs>(DEFAULT_DEMO_RAW_INPUTS);
  const initialEval = evaluateRawInputs(DEFAULT_DEMO_RAW_INPUTS);
  const [result, setResult] = useState<DemoCalculationResult | null>(initialEval.result);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [isStale, setIsStale] = useState(false);

  function updateField(key: FieldKey, value: string) {
    const nextInputs = { ...inputs, [key]: value };
    setInputs(nextInputs);
    const evaluation = evaluateRawInputs(nextInputs);
    setErrors(evaluation.errors);
    if (evaluation.result) {
      setResult(evaluation.result);
      setIsStale(false);
    } else {
      setIsStale(true);
    }
  }

  function handleCalculate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const evaluation = evaluateRawInputs(inputs);
    setErrors(evaluation.errors);
    if (evaluation.result) {
      setResult(evaluation.result);
      setIsStale(false);
    } else {
      setIsStale(true);
    }
  }

  function handleReset() {
    setInputs(DEFAULT_DEMO_RAW_INPUTS);
    const evaluation = evaluateRawInputs(DEFAULT_DEMO_RAW_INPUTS);
    setErrors({});
    setResult(evaluation.result);
    setIsStale(false);
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="rounded-lg">
            <BrandLogo size="sm" />
          </Link>
          <nav aria-label="Public navigation" className="flex items-center gap-2 text-sm">
            <Link to="/" className="button-ghost">
              Home
            </Link>
            {IS_PUBLIC_DEMO_MODE ? (
              <Link to="/login" className="button-secondary">
                Account Status
              </Link>
            ) : (
              <>
                <Link to="/login" className="button-secondary">
                  Login
                </Link>
                <Link to="/register" className="button">
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <PageHeader
          title="Solar energy calculator"
          detail="Explore deterministic solar energy and avoided electricity cost estimates entirely in your browser—no sign-in, database, or weather API call required."
          actions={<Badge tone="blue">Client-side calculator</Badge>}
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <Card>
              <h2 className="text-lg font-semibold text-ink">System configuration</h2>
              <p className="mt-1 text-sm text-muted">
                Adjust any parameter to recalculate at standard reference irradiance{" "}
                <span className="font-semibold text-ink">Gref = 1 kW/m²</span>.
              </p>

              <form className="mt-5 space-y-4" noValidate onSubmit={handleCalculate}>
                {FIELD_META.map((field) => {
                  const errMsg = errors[field.key];
                  const inputId = `demo-${field.key}`;
                  const errId = `${inputId}-error`;
                  const hintId = `${inputId}-hint`;
                  return (
                    <div className="field" key={field.key}>
                      <label
                        htmlFor={inputId}
                        className="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink"
                      >
                        <span>{field.label}</span>
                        <span className="text-xs font-medium text-muted">{field.unit}</span>
                      </label>
                      <input
                        id={inputId}
                        name={field.key}
                        type="number"
                        step={field.step}
                        value={inputs[field.key]}
                        onChange={(e) => updateField(field.key, e.target.value)}
                        aria-invalid={Boolean(errMsg)}
                        aria-describedby={errMsg ? `${errId} ${hintId}` : hintId}
                      />
                      {errMsg && (
                        <p id={errId} className="error" role="alert">
                          {errMsg}
                        </p>
                      )}
                      <p id={hintId} className="text-xs text-muted">
                        {field.hint}
                      </p>
                    </div>
                  );
                })}

                <div className="flex flex-wrap gap-3 pt-2">
                  <Button type="submit">
                    <Calculator className="h-4 w-4" aria-hidden="true" />
                    <span>Calculate</span>
                  </Button>
                  <Button type="button" variant="secondary" onClick={handleReset}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Reset defaults</span>
                  </Button>
                </div>
              </form>
            </Card>
          </div>

          <div className="space-y-5 lg:col-span-6">
            {isStale && (
              <AlertBanner tone="warning" title="Inputs need attention">
                <span role="status">
                  Showing last valid calculation. Fix highlighted input errors to refresh results.
                </span>
              </AlertBanner>
            )}

            <Card blue className={isStale ? "opacity-70" : ""}>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-100">
                Estimated daily generation
              </p>
              <p className="mt-2 text-4xl font-extrabold tracking-tight text-white">
                {result
                  ? `${result.dailyEnergyKwh.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kWh`
                  : "—"}
              </p>
              <p className="mt-2 text-sm text-blue-100">
                Based on equivalent peak sunlight hours at 1 kW/m² reference irradiance.
              </p>
            </Card>

            <div className={`grid gap-4 sm:grid-cols-2 ${isStale ? "opacity-70" : ""}`}>
              <Card>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  System capacity
                </p>
                <p className="mt-2 text-2xl font-extrabold text-ink">
                  {result
                    ? `${result.capacityKwp.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kWp`
                    : "—"}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Daily irradiation
                </p>
                <p className="mt-2 text-2xl font-extrabold text-ink">
                  {result
                    ? `${result.dailyIrradiationKwhM2.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kWh/m²`
                    : "—"}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Monthly energy (30-day)
                </p>
                <p className="mt-2 text-2xl font-extrabold text-primary">
                  {result
                    ? `${result.monthlyEnergyKwh.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kWh`
                    : "—"}
                </p>
              </Card>
              <Card>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Potential monthly savings
                </p>
                <p className="mt-2 text-2xl font-extrabold text-success">
                  {result
                    ? `INR ${result.monthlySavingsInr.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
                    : "—"}
                </p>
              </Card>
            </div>

            <Card>
              <h2 className="text-base font-semibold text-ink">Assumptions &amp; limitations</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
                <li>
                  <strong className="text-ink">Peak sunlight hours (PSH):</strong> equivalent hours at{" "}
                  1 kW/m² reference irradiance, not clock daylight duration.
                </li>
                <li>
                  <strong className="text-ink">Performance ratio (PR):</strong> already aggregates
                  real-system losses for this simplified calculator; no additional weather,
                  temperature, or tilt factors are applied here.
                </li>
                <li>
                  <strong className="text-ink">30-day savings assumption:</strong> potential avoided
                  electricity cost assuming all generation offsets purchases at the entered INR
                  tariff; excludes fixed charges, export rates, financing, and taxes.
                </li>
                <li>
                  <strong className="text-ink">Estimate disclaimer:</strong> site shading, local
                  weather, installation geometry, and actual self-consumption affect real output;
                  this calculator provides no accuracy guarantee.
                </li>
              </ul>

              <div className="mt-5 border-t border-border pt-4">
                {IS_PUBLIC_DEMO_MODE ? (
                  <p className="text-xs text-muted">
                    Public Demo Release: authenticated forecasting, MySQL persistence, and live
                    OpenWeatherMap lookups are disabled in this frontend-only deployment.{" "}
                    <Link to="/login" className="font-semibold text-primary hover:underline">
                      View deployment status
                    </Link>
                    .
                  </p>
                ) : (
                  <Link to="/register" className="button w-full">
                    <span>Register for detailed forecasting and analytics</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
