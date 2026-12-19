import Image from "next/image";

// Decorative marketing illustration only. Never use this fixture as authenticated data.
export function SampleDashboard() {
return (
<div className="phq-dash" aria-hidden="true">
<div className="phq-side"><Image className="phq-logo" src="/hq/logo-on-dark.svg" alt="Project HQ" width={143} height={27} />
<div className="phq-line phq-work"><b className="phq-tile">N</b> Northstar Studio <span className="phq-end"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6"/></svg></span></div>
<div className="phq-label">Workspace</div>
<div className="phq-tab phq-sel"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z"/></svg>Overview</div>
<div className="phq-tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-5-8M8 11l4 4 10-11"/></svg>My Tasks</div>
<div className="phq-tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6l9-4 9 4-9 5zM3 12l9 5 9-5M3 17l9 5 9-5"/></svg>Projects</div>
<div className="phq-tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v16H4zM8 3v4m8-4v4M4 11h16"/></svg>Calendar</div>
<div className="phq-label">Intelligence</div>
<div className="phq-tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3ZM19 2v6M16 5h6"/></svg>Copilot</div>
<div className="phq-tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/></svg>Daily briefing</div>
<div className="phq-label">Knowledge</div>
<div className="phq-tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15"/></svg>Library</div>
<div className="phq-tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2"/></svg>Activity</div>
<div className="phq-label">Favorites</div>
<div className="phq-tab"><span className="phq-dot" style={{"background": "#928aff"}}/>Orion Mobile</div>
<div className="phq-tab"><span className="phq-dot" style={{"background": "#49d5af"}}/>Atlas Research</div>
<div style={{"marginTop": "auto"}}>
<div className="phq-tab"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h7m4 0h7M3 17h11m4 0h3M10 4h4v4h-4zM14 15h4v4h-4z"/></svg>Settings</div></div></div>
<div><header>
<div className="phq-line"><span className="phq-phone"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg></span><span className="phq-hide phq-muted">Workspace   / </span> Overview</div>
<div className="phq-line">
<div className="phq-line phq-search"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6"/></svg>Search or run a command <kbd className="phq-end">Ctrl K</kbd></div>
<div className="phq-btn phq-primary"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h16M12 4v16"/></svg> Create</div><b className="phq-avatar">AJ</b></div></header>
<div className="phq-content">
<div className="phq-row">
<div>
<div className="phq-label">Thursday, 17 December</div><h1>Good morning, Alex</h1><p>3 tasks due today across 4 active projects.</p></div>
<div className="phq-hide">
<div className="phq-btn"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3ZM19 2v6M16 5h6"/></svg> Plan a project</div></div></div>
<div className="phq-stats">
<div className="phq-panel"><span className="phq-muted">Active projects</span>
<div className="phq-row"><b className="phq-number">4</b><svg aria-hidden="true" viewBox="0 0 90 30"><polyline fill="none" stroke="#928aff" strokeWidth="2.3" points="0,24 14,20 23,22 39,12 53,16 68,7 79,10 90,3"/></svg></div></div>
<div className="phq-panel"><span className="phq-muted">Open tasks</span>
<div className="phq-row"><b className="phq-number">18</b><svg aria-hidden="true" viewBox="0 0 90 30"><polyline fill="none" stroke="#49d5af" strokeWidth="2.3" points="0,12 10,17 26,9 37,13 51,4 63,18 76,14 90,22"/></svg></div></div>
<div className="phq-panel"><span className="phq-muted">Due today</span>
<div className="phq-row"><b className="phq-number">3</b><svg aria-hidden="true" viewBox="0 0 90 30"><polyline fill="none" stroke="#ffbc77" strokeWidth="2.3" points="0,24 12,20 26,24 36,9 51,16 68,12 80,15 90,6"/></svg></div></div>
<div className="phq-panel"><span className="phq-muted">Completed this week</span>
<div className="phq-row"><b className="phq-number">12</b><svg aria-hidden="true" viewBox="0 0 90 30"><polyline fill="none" stroke="#7dbbff" strokeWidth="2.3" points="0,24 13,18 27,22 43,13 54,17 69,6 78,11 90,3"/></svg></div></div></div>
<div className="phq-cols">
<div>
<div className="phq-panel">
<div className="phq-row"><h3>Active projects</h3><small className="phq-violet">View all   →</small></div>
<div className="phq-proj">
<div className="phq-line"><span className="phq-tile" style={{"color": "#928aff", "background": "#928aff20"}}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6l9-4 9 4-9 5zM3 12l9 5 9-5M3 17l9 5 9-5"/></svg></span>
<div><b>Orion Mobile</b><br/><small>12 of 16 tasks</small></div></div>
<div className="phq-line">
<div className="phq-bar">
<div style={{"background": "#928aff", "width": "75%"}}/></div><small>75%</small></div><span className="phq-chip" style={{"background": "#49d5af16", "color": "#59dcb5"}}>On track</span></div>
<div className="phq-proj">
<div className="phq-line"><span className="phq-tile" style={{"color": "#49d5af", "background": "#49d5af20"}}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15"/></svg></span>
<div><b>Atlas Research</b><br/><small>6 of 10 tasks</small></div></div>
<div className="phq-line">
<div className="phq-bar">
<div style={{"background": "#49d5af", "width": "60%"}}/></div><small>60%</small></div><span className="phq-chip" style={{"background": "#49d5af16", "color": "#59dcb5"}}>On track</span></div>
<div className="phq-proj">
<div className="phq-line"><span className="phq-tile" style={{"color": "#ffbc77", "background": "#ffbc7720"}}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z"/></svg></span>
<div><b>Studio Website</b><br/><small>5 of 12 tasks</small></div></div>
<div className="phq-line">
<div className="phq-bar">
<div style={{"background": "#ffbc77", "width": "42%"}}/></div><small>42%</small></div><span className="phq-chip" style={{"background": "#ffbc7718", "color": "#ffbc77"}}>At risk</span></div>
<div className="phq-proj">
<div className="phq-line"><span className="phq-tile" style={{"color": "#7dbbff", "background": "#7dbbff20"}}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M5 22V3l14 2-3 5 3 5-14-2"/></svg></span>
<div><b>Beacon API</b><br/><small>8 of 10 tasks</small></div></div>
<div className="phq-line">
<div className="phq-bar">
<div style={{"background": "#7dbbff", "width": "80%"}}/></div><small>80%</small></div><span className="phq-chip" style={{"background": "#49d5af16", "color": "#59dcb5"}}>On track</span></div></div>
<div className="phq-panel">
<div className="phq-row"><h3>Due today</h3><small className="phq-violet">View all   →</small></div>
<div className="phq-line phq-item"><span className="phq-muted"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0"/></svg></span>Review the onboarding flow<small className="phq-end" style={{"color": "#928aff"}}>Orion Mobile</small></div>
<div className="phq-line phq-item"><span className="phq-muted"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0"/></svg></span>Confirm interview dates<small className="phq-end" style={{"color": "#49d5af"}}>Atlas Research</small></div>
<div className="phq-line phq-item"><span className="phq-muted"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0"/></svg></span>Get approval for homepage copy<small className="phq-end" style={{"color": "#ffbc77"}}>Studio Website</small></div></div></div>
<div>
<div className="phq-panel phq-brief">
<div className="phq-line phq-violet"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3ZM19 2v6M16 5h6"/></svg><b>Copilot briefing</b></div><p>Orion Mobile has four tasks left before beta. Review onboarding today so the team can test it tomorrow.</p>
<div className="phq-btn">Open briefing <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></div></div>
<div className="phq-panel">
<div className="phq-row"><h3>Upcoming milestones</h3><small className="phq-violet">View all   →</small></div>
<div className="phq-item phq-line">
<div className="phq-date"><small>DEC</small><br/><b>21</b></div>
<div><b>Orion beta launch</b><br/><small>Orion Mobile</small></div></div>
<div className="phq-item phq-line">
<div className="phq-date"><small>DEC</small><br/><b>23</b></div>
<div><b>Publish findings</b><br/><small>Atlas Research</small></div></div>
<div className="phq-item phq-line">
<div className="phq-date"><small>DEC</small><br/><b>28</b></div>
<div><b>Website launch</b><br/><small>Studio Website</small></div></div></div></div></div></div></div></div>)
}
