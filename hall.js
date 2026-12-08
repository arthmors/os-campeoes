'use strict';

function renderHall() {
    const clubs = [['Real Madrid',15],['Milan',7],['Bayern de Munique',6],['Liverpool',6],['Barcelona',5],['Ajax',4],['Inter de Milão',3],['Manchester United',3]];
    const scorers = [['Cristiano Ronaldo',140],['Lionel Messi',129],['Robert Lewandowski',109],['Karim Benzema',90],['Kylian Mbappé',76],['Raúl',71],['Erling Haaland',62],['Harry Kane',58],['Thomas Müller',57],['Ruud van Nistelrooy',56]];
    function ranking(list, unit) {
      return list.map(([name, value], i) => `<div class="hall-row"><span>${list.findIndex(row => row[1] === value)+1}</span><div>${esc(name)}<div class="hall-bar"><i style="width:${value / list[0][1] * 100}%"></i></div></div><b>${value} <small>${unit}</small></b></div>`).join('');
    }
    $('#hall-clubs').innerHTML = ranking(clubs, 'títulos');
    $('#hall-scorers').innerHTML = ranking(scorers, 'gols');
}
