const paths:Record<string,string>={
 back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',close:'M6 6l12 12M6 18L18 6',
 send:'M12 20V4M5 11l7-7 7 7',home:'M3 11l9-8 9 8v10h-6v-7H9v7H3z',
 album:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 16l5-5 6 6 3-3 4 4M16 7a1.5 1.5 0 1 0 .01 0',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 menu:'M4 6h16M4 12h16M4 18h16',
 sliders:'M3 7h3m4 0h11M3 17h11m4 0h3M8 5a2 2 0 1 0 .01 0M16 15a2 2 0 1 0 .01 0',
 phone:'M6 3l4 5-3 3q2 4 6 6l3-3 5 4q0 4-5 3C9 20 4 15 3 8Q2 3 6 3Z',
 video:'M3 6h12v12H3zM15 10l6-4v12l-6-4Z',
 bubble:'M20 12C20 17 15 21 9 19L4 21l1-5C0 8 7 2 13 4Q20 5 20 12Z',
 heart:'M12 20L4 12C-2 5 8 0 12 7c4-7 14-2 8 5Z',
 loud:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
 mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m-6 0 6-6',
 radio:'M12 10a2 2 0 1 0 .01 0M7 7q-5 5 0 10M17 7q5 5 0 10M4 4q-8 8 0 16M20 4q8 8 0 16',
 camera:'M3 7h4l2-3h6l2 3h4v13H3zM12 9a4 4 0 1 0 .01 0',
 eye:'M2 12Q12-3 22 12 12 27 2 12ZM12 9a3 3 0 1 0 .01 0',
 umbrella:'M2 12a10 9 0 1 1 20 0Q19 10 16 12Q12 10 8 12Q5 10 2 12M12 12v7q0 4-4 2',
 play:'M7 4l13 8-13 8z',star:'M12 1Q13 11 22 12Q13 13 12 23Q11 13 2 12Q11 11 12 1Z',
 clock:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',reset:'M3 5v6h6M4 10A8 8 0 1 1 6 18',
 pin:'M12 22Q-1 9 7 4a8 8 0 0 1 10 0q8 5-5 18ZM12 7a2 2 0 1 0 .01 0',
 check:'M4 12l5 5L20 6'
}
export const icon=(name:string)=>'<svg class="ico" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="'+paths[name]+'"/></svg>'
