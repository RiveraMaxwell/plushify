export function LoadingScreen() {
  return <div className="loading-screen" role="status" aria-live="polite" aria-atomic="true">
    <div className="loading-screen-content">
<span className="loading-brand" aria-hidden="true">R</span>
      <p className="loading-text">loading....</p>
    </div>
  </div>
}