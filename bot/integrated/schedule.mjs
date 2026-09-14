// Local bot schedule: exact Korean wall-clock times, with bounded catch-up.
export function dueJobs(date,time,state){const jobs=[];if(time>='06:10'&&time<'07:30'&&state.scan_date!==date)jobs.push('prefetch');if(time>='07:45'&&time<'12:00'&&state.report_date!==date)jobs.push('morning');if(time>='15:40'&&time<'20:00'&&state.korea_date!==date)jobs.push('kr');return jobs;}
