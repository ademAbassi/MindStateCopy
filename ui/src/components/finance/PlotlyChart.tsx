// ui/src/components/finance/PlotlyChart.tsx
import React, { useEffect, useRef } from 'react';

interface PlotlyChartProps {
    plotlyJson: string;
    title?: string;
    className?: string;
}

declare global {
    interface Window {
        Plotly: any;
    }
}

const PlotlyChart: React.FC<PlotlyChartProps> = ({ plotlyJson, title, className = '' }) => {
    const chartRef = useRef<HTMLDivElement>(null);
    const plotlyLoaded = useRef(false);

    useEffect(() => {
        // Load Plotly from CDN if not already loaded
        const loadPlotly = async () => {
            if (window.Plotly) {
                renderChart();
                return;
            }

            if (plotlyLoaded.current) return;
            plotlyLoaded.current = true;

            const script = document.createElement('script');
            script.src = 'https://cdn.plot.ly/plotly-2.27.0.min.js';
            script.async = true;
            script.onload = () => {
                renderChart();
            };
            document.head.appendChild(script);
        };

        const renderChart = () => {
            if (!chartRef.current || !window.Plotly || !plotlyJson) return;

            try {
                const chartData = JSON.parse(plotlyJson);
                
                // Customize layout for better appearance
                // Strip template to preserve per-trace marker colors (graduated gradients)
                const { template, ...restLayout } = chartData.layout || {};
                const layout = {
                    ...restLayout,
                    autosize: true,
                };
                // Ensure margin is wide enough for large numbers
                if (!layout.margin || layout.margin.l < 80) {
                    layout.margin = { ...layout.margin, l: 90, r: 30, t: 60, b: 70 };
                }

                const config = {
                    responsive: true,
                    displayModeBar: true,
                    displaylogo: false,
                    modeBarButtonsToRemove: ['lasso2d', 'select2d'],
                };

                window.Plotly.newPlot(
                    chartRef.current,
                    chartData.data,
                    layout,
                    config
                );
            } catch (error) {
                console.error('Error rendering chart:', error);
            }
        };

        loadPlotly();

        // Cleanup
        return () => {
            if (chartRef.current && window.Plotly) {
                window.Plotly.purge(chartRef.current);
            }
        };
    }, [plotlyJson]);

    // Handle window resize
    useEffect(() => {
        const handleResize = () => {
            if (chartRef.current && window.Plotly) {
                window.Plotly.Plots.resize(chartRef.current);
            }
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    return (
        <div className={`bg-white rounded-lg shadow-sm border border-gray-200 p-4 ${className}`}>
            {title && (
                <h3 className="text-lg font-semibold text-gray-800 mb-3">{title}</h3>
            )}
            <div 
                ref={chartRef} 
                className="w-full"
                style={{ minHeight: '400px' }}
            />
        </div>
    );
};

export default PlotlyChart;
