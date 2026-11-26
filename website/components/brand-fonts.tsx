export function BrandFonts() {
  return (
    <>
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Source+Sans+3:wght@400;500;600&display=swap"
      />
      <style>{`
        #ws-header, #ws-body, #ws-footer, button, summary {
          font-family: "Source Sans 3", ui-sans-serif, sans-serif;
        }
        .font-brand-primary, h1, h2, h3 {
          font-family: "Space Grotesk", ui-sans-serif, sans-serif;
        }
        ::selection { background: rgba(245, 158, 11, 0.35); color: #fff; }
      `}</style>
    </>
  );
}

export const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary";
