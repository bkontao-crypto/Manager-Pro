    // Chart.js n'est chargé qu'à la demande (vues qui dessinent un graphique).
    // whenChart(fn, onFail) : exécute fn une fois Chart disponible ; chartTask(fn, delay) = setTimeout + whenChart.
    (function () {
      var pending = null;
      function load() {
        if (typeof Chart !== 'undefined') return Promise.resolve();
        if (!pending) {
          pending = new Promise(function (ok, ko) {
            var s = document.createElement('script');
            s.src = '/vendor/chart.umd.min.js';
            s.onload = function () { ok(); };
            s.onerror = function () { pending = null; s.remove(); ko(); };
            document.head.appendChild(s);
          });
        }
        return pending;
      }
      window.whenChart = function (fn, onFail) {
        if (typeof Chart !== 'undefined') return fn();
        return load().then(function () { if (typeof Chart !== 'undefined') fn(); }, function () { if (onFail) onFail(); });
      };
      window.chartTask = function (fn, delay) {
        return setTimeout(function () { window.whenChart(fn); }, delay);
      };
    })();
