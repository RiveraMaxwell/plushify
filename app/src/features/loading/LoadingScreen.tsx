export function LoadingScreen() {
  return <div className="loading-screen" role="status" aria-live="polite" aria-atomic="true">
    <div className="loading-screen-content">
      <span className="loading-brand" aria-hidden="true">S</span>
      <div className="loading-stitches" aria-hidden="true"><i /><i /><i /></div>
      <p>loading....</p>
    </div>
  </div>
}