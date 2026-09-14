module.exports = (sequelize, DataTypes) => {
  const ArchiveState = sequelize.define(
    'archiveState',
    {
      id: {
        allowNull: false,
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
      },
      // 归档绝对路径，扫描时的唯一标识
      path: {
        allowNull: false,
        type: DataTypes.STRING,
        unique: true
      },
      rootPath: {
        allowNull: true,
        type: DataTypes.STRING
      },
      size: {
        allowNull: true,
        type: DataTypes.BIGINT
      },
      // 用来判断文件是否变化（增量扫描依据）
      mtimeMs: {
        allowNull: true,
        type: DataTypes.BIGINT
      },
      pageCount: {
        allowNull: true,
        type: DataTypes.INTEGER
      },
      // ready | error | missing
      status: {
        allowNull: false,
        type: DataTypes.STRING,
        defaultValue: 'ready'
      },
      note: {
        allowNull: true,
        type: DataTypes.TEXT
      },
      mangaId: {
        allowNull: true,
        type: DataTypes.UUID
      },
      scannedAt: {
        allowNull: true,
        type: DataTypes.DATE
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
      modelName: 'archiveState'
    }
  )

  ArchiveState.associate = function (models) {
    // associations can be defined here
  }
  return ArchiveState
}
