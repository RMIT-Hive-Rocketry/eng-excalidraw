export interface SymbolItem {
  symbol: string;
  label: string;
}

export interface SymbolCategory {
  id: string;
  label: string;
  symbols: readonly SymbolItem[];
}

export const ENGINEERING_SYMBOL_CATEGORIES: readonly SymbolCategory[] = [
  {
    id: "greek",
    label: "Greek",
    symbols: [
      { symbol: "α", label: "alpha" },
      { symbol: "β", label: "beta" },
      { symbol: "γ", label: "gamma" },
      { symbol: "δ", label: "delta" },
      { symbol: "ε", label: "epsilon" },
      { symbol: "ζ", label: "zeta" },
      { symbol: "η", label: "eta" },
      { symbol: "θ", label: "theta" },
      { symbol: "λ", label: "lambda" },
      { symbol: "μ", label: "mu" },
      { symbol: "ν", label: "nu" },
      { symbol: "π", label: "pi" },
      { symbol: "ρ", label: "rho" },
      { symbol: "σ", label: "sigma" },
      { symbol: "τ", label: "tau" },
      { symbol: "φ", label: "phi" },
      { symbol: "ψ", label: "psi" },
      { symbol: "ω", label: "omega" },
      { symbol: "Δ", label: "Delta" },
      { symbol: "Θ", label: "Theta" },
      { symbol: "Σ", label: "Sigma" },
      { symbol: "Φ", label: "Phi" },
      { symbol: "Ω", label: "Omega" },
    ],
  },
  {
    id: "math",
    label: "Math",
    symbols: [
      { symbol: "±", label: "plus-minus" },
      { symbol: "×", label: "multiply" },
      { symbol: "÷", label: "divide" },
      { symbol: "·", label: "dot" },
      { symbol: "≈", label: "approx" },
      { symbol: "≠", label: "not equal" },
      { symbol: "≤", label: "less/equal" },
      { symbol: "≥", label: "greater/equal" },
      { symbol: "≡", label: "identical" },
      { symbol: "∝", label: "proportional" },
      { symbol: "∞", label: "infinity" },
      { symbol: "√", label: "sqrt" },
      { symbol: "∂", label: "partial" },
      { symbol: "∫", label: "integral" },
      { symbol: "∑", label: "sum" },
      { symbol: "∇", label: "nabla" },
      { symbol: "°", label: "degree" },
      { symbol: "′", label: "prime / arcmin" },
      { symbol: "″", label: "double prime / arcsec" },
      { symbol: "²", label: "squared" },
      { symbol: "³", label: "cubed" },
    ],
  },
  {
    id: "electrical",
    label: "Electrical",
    symbols: [
      { symbol: "Ω", label: "ohm" },
      { symbol: "µF", label: "microfarad" },
      { symbol: "µH", label: "microhenry" },
      { symbol: "kΩ", label: "kilohm" },
      { symbol: "MΩ", label: "megohm" },
      { symbol: "⏚", label: "earth ground" },
      { symbol: "⎓", label: "DC current" },
      { symbol: "∿", label: "AC sine wave" },
      { symbol: "∠", label: "phasor angle" },
      { symbol: "Φ", label: "magnetic flux" },
    ],
  },
  {
    id: "gdt",
    label: "Mech / GD&T",
    symbols: [
      { symbol: "Ø", label: "diameter" },
      { symbol: "±", label: "tolerance" },
      { symbol: "⊥", label: "perpendicularity" },
      { symbol: "∥", label: "parallelism" },
      { symbol: "⌖", label: "true position" },
      { symbol: "⌒", label: "profile of line" },
      { symbol: "⌓", label: "profile of surface" },
      { symbol: "⏥", label: "flatness" },
      { symbol: "○", label: "circularity" },
      { symbol: "⌭", label: "cylindricity" },
      { symbol: "↗", label: "circular runout" },
      { symbol: "⌰", label: "total runout" },
      { symbol: "Ⓜ", label: "MMC" },
      { symbol: "Ⓛ", label: "LMC" },
    ],
  },
];
