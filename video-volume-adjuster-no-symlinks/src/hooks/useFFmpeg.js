import { useState, useRef, useCallback } from 'react'

export const useFFmpeg = () => {
  const [isLoaded, setIsLoaded] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const ffmpegRef = useRef(null)

  const load = useCallback(async () => {
    if (isLoaded) return

    setIsLoading(true)
    try {
      // FFmpegが読み込まれるまで待機
      let attempts = 0
      while (!window.FFmpeg && attempts < 50) {
        await new Promise(resolve => setTimeout(resolve, 100))
        attempts++
      }

      if (!window.FFmpeg) {
        throw new Error('FFmpeg could not be loaded from CDN')
      }

      // FFmpegインスタンスを作成
      const ffmpeg = window.FFmpeg.createFFmpeg({ 
        log: true,
        corePath: 'https://unpkg.com/@ffmpeg/core@0.11.0/dist/ffmpeg-core.js'
      })
      
      ffmpegRef.current = ffmpeg

      // FFmpegを読み込み
      await ffmpeg.load()

      setIsLoaded(true)
    } catch (error) {
      console.error('Failed to load FFmpeg:', error)
      throw error
    } finally {
      setIsLoading(false)
    }
  }, [isLoaded])

  const adjustVolume = useCallback(async (file, volumeLevel, onProgress) => {
    if (!isLoaded || !ffmpegRef.current) {
      throw new Error('FFmpeg is not loaded')
    }

    const ffmpeg = ffmpegRef.current
    const inputFileName = 'input.mp4'
    const outputFileName = 'output.mp4'

    try {
      // 既存のファイルをクリーンアップ
      try {
        ffmpeg.FS('unlink', inputFileName)
      } catch (e) {
        // ファイルが存在しない場合は無視
      }
      try {
        ffmpeg.FS('unlink', outputFileName)
      } catch (e) {
        // ファイルが存在しない場合は無視
      }

      // 入力ファイルを書き込み
      const fileData = new Uint8Array(await file.arrayBuffer())
      ffmpeg.FS('writeFile', inputFileName, fileData)

      // 音量フィルターの値を計算
      // volumeLevel は 1-100, 50を0dBとして変換
      const volumeDb = (volumeLevel - 50) * 0.6 // 大まかな変換
      const volumeFilter = Math.pow(10, volumeDb / 20)

      // 進捗監視を設定
      ffmpeg.setProgress(({ ratio }) => {
        if (onProgress) {
          onProgress(Math.round(ratio * 100))
        }
      })

      // FFmpegコマンドを実行して音量調整
      await ffmpeg.run(
        '-i', inputFileName,
        '-af', `volume=${volumeFilter}`,
        '-c:v', 'libx264', // H.264エンコーディングを強制
        '-preset', 'fast',
        '-crf', '23',
        outputFileName
      )

      // 出力ファイルを読み取り
      const data = ffmpeg.FS('readFile', outputFileName)
      
      // ファイルをクリーンアップ
      ffmpeg.FS('unlink', inputFileName)
      ffmpeg.FS('unlink', outputFileName)

      // Blobを作成してダウンロード用URLを生成
      const blob = new Blob([data.buffer], { type: 'video/mp4' })
      return blob
    } catch (error) {
      console.error('Error processing video:', error)
      // エラー時もファイルをクリーンアップ
      try {
        ffmpeg.FS('unlink', inputFileName)
        ffmpeg.FS('unlink', outputFileName)
      } catch (e) {
        // クリーンアップエラーは無視
      }
      throw error
    }
  }, [isLoaded])

  const getVideoInfo = useCallback(async (file) => {
    if (!isLoaded || !ffmpegRef.current) {
      // FFmpegが読み込まれていない場合は基本情報のみ返す
      return {
        duration: 0,
        size: file.size,
        codec: file.type,
        name: file.name
      }
    }

    const ffmpeg = ffmpegRef.current
    const inputFileName = 'probe.mp4'

    try {
      // 既存のファイルをクリーンアップ
      try {
        ffmpeg.FS('unlink', inputFileName)
      } catch (e) {
        // ファイルが存在しない場合は無視
      }

      const fileData = new Uint8Array(await file.arrayBuffer())
      ffmpeg.FS('writeFile', inputFileName, fileData)
      
      // ffprobeを使用して動画情報を取得
      await ffmpeg.run(
        '-i', inputFileName,
        '-f', 'null', '-'
      )

      // ファイルをクリーンアップ
      ffmpeg.FS('unlink', inputFileName)

      // 実際の実装では、ffmpegの出力をパースして詳細情報を取得
      // 現在は基本情報を返す
      return {
        duration: 0, // ffmpegの出力からパースする必要がある
        size: file.size,
        codec: file.type,
        name: file.name
      }
    } catch (error) {
      console.error('Error getting video info:', error)
      // エラー時もファイルをクリーンアップ
      try {
        ffmpeg.FS('unlink', inputFileName)
      } catch (e) {
        // クリーンアップエラーは無視
      }
      // 基本情報を返す
      return {
        duration: 0,
        size: file.size,
        codec: file.type,
        name: file.name
      }
    }
  }, [isLoaded])

  const cleanup = useCallback(() => {
    if (!ffmpegRef.current) return

    const ffmpeg = ffmpegRef.current
    
    // 仮想ファイルシステムの全ファイルをクリーンアップ
    try {
      const files = ffmpeg.FS('readdir', '/')
      files.forEach(fileName => {
        if (fileName !== '.' && fileName !== '..' && fileName !== 'tmp' && fileName !== 'home') {
          try {
            ffmpeg.FS('unlink', fileName)
          } catch (e) {
            // ファイル削除エラーは無視
          }
        }
      })
    } catch (error) {
      console.error('Error during cleanup:', error)
    }
  }, [])

  return {
    isLoaded,
    isLoading,
    load,
    adjustVolume,
    getVideoInfo,
    cleanup
  }
}

