export function BrandLockup({ theme }) {
  return (
    <div className="brand-lockup">
      <img
        className="brand-logo"
        src={`${import.meta.env.BASE_URL}branding/${theme === 'dark' ? 'magpie-dark' : 'magpie-light'}.svg`}
        alt="Melbourne ArtStudio"
      />
      <div>
        <div className="brand-mark">
          <strong>Melbourne</strong> ArtStudio
        </div>
      </div>
    </div>
  )
}
