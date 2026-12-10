import React, { useEffect, useRef } from 'react';

export function CategoryStockSalesChart({ categorias = [], dark = false }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !window.Chart) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const labels = categorias.map(c => c.categoria || c.nombre || 'Sin Cat.');
    const stockData = categorias.map(c => Number(c.stock_total || 0));
    const ventasData = categorias.map(c => Number(c.unidades_vendidas || 0));

    chartRef.current = new window.Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Stock Disponible (un.)',
            data: stockData,
            backgroundColor: dark ? 'rgba(16, 185, 129, 0.85)' : '#059669',
            borderRadius: 6
          },
          {
            label: 'Unidades Vendidas',
            data: ventasData,
            backgroundColor: dark ? 'rgba(99, 102, 241, 0.85)' : '#4f46e5',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: {
              color: dark ? '#cbd5e1' : '#334155',
              font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' }
            }
          }
        },
        scales: {
          x: {
            ticks: { color: dark ? '#94a3b8' : '#475569', font: { size: 10 } },
            grid: { display: false }
          },
          y: {
            beginAtZero: true,
            ticks: { color: dark ? '#94a3b8' : '#475569', font: { size: 10 } },
            grid: { color: dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)' }
          }
        }
      }
    });

    return () => {
      if (chartRef.current) chartRef.current.destroy();
    };
  }, [categorias, dark]);

  return (
    <div className="h-64 w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
