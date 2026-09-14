module.exports = (sequelize, DataTypes) => {
  const File = sequelize.define(
    'file',
    {
      id: {
        allowNull: false,
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
      },
      mangaId: {
        allowNull: false,
        type: DataTypes.UUID
      },
      chapterId: {
        allowNull: false,
        type: DataTypes.UUID
      },
      chapterNumber: {
        allowNull: false,
        type: DataTypes.STRING
      },
      pageNumber: {
        allowNull: false,
        type: DataTypes.NUMBER
      },
      relativePath: {
        allowNull: false,
        type: DataTypes.STRING
      },
      path: {
        allowNull: false,
        type: DataTypes.STRING
      },
      // ---- 直读式（本地库）新增 ----
      // 页不再是磁盘上的独立图片文件，而是"某个压缩包里的某个条目"
      archivePath: {
        allowNull: true,
        type: DataTypes.STRING
      },
      entryName: {
        allowNull: true,
        type: DataTypes.STRING
      },
      mimeType: {
        allowNull: true,
        type: DataTypes.STRING
      },
      // 归档从磁盘消失时置位：记录保留、界面隐藏
      isMissing: {
        allowNull: false,
        type: DataTypes.BOOLEAN,
        defaultValue: false
      },
      fileName: {
        allowNull: false,
        type: DataTypes.STRING
      },
      lang: {
        allowNull: true,
        type: DataTypes.STRING,
        defaultValue: 'en'
      },
      source: {
        allowNull: true,
        type: DataTypes.STRING
      },
      format: {
        allowNull: true,
        type: DataTypes.STRING
      },
      type: {
        allowNull: true,
        type: DataTypes.STRING
      },
      size: {
        allowNull: false,
        type: DataTypes.BIGINT
      },
      // 0: ADDED, 1: WANTED 2: GRABBED 3:DOWNLOADED 4:ERROR
      state: {
        allowNull: false,
        type: DataTypes.INTEGER,
        defaultValue: 0
      },
      isDeleted: {
        allowNull: false,
        type: DataTypes.BOOLEAN,
        defaultValue: false
      },
      createdAt: {
        allowNull: false,
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
      },
      updatedAt: {
        allowNull: false,
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
      }
    },
    {
      freezeTableName: true,
      timestamps: false,
      sequelize,
      modelName: 'file'
    }
  )

  File.associate = function (models) {
    // associations can be defined here
  }
  return File
}
